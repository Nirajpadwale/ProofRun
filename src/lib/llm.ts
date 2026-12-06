import fs from "fs";
import https from "https";
import tls from "tls";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { ZodType, ZodTypeDef } from "zod";

export type LLMMode = "GROQ" | "OPENAI" | "GEMINI";

function getCaBundle(): string[] | undefined {
  const macCaPath = "/etc/ssl/cert.pem";
  if (fs.existsSync(macCaPath)) {
    return [...tls.rootCertificates, fs.readFileSync(macCaPath, "utf8")];
  }
  return undefined;
}

function postJsonWithCa(
  urlStr: string,
  headers: Record<string, string>,
  payload: unknown
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const bodyStr = JSON.stringify(payload);
    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
        },
        ca: getCaBundle(),
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 500,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.setTimeout(25000, () => {
      req.destroy(new Error("LLM request timed out"));
    });
    req.on("error", reject);
    req.write(bodyStr);
    req.end();
  });
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

export async function callStructuredJsonLLM<T>(params: {
  systemPrompt: string;
  userText: string;
  schema: ZodType<T, ZodTypeDef, unknown>;
  temperature?: number;
  imageInput?: { base64: string; mimeType: string };
}): Promise<{ data: T; mode: LLMMode } | null> {
  const { systemPrompt, userText, schema, temperature = 0, imageInput } = params;

  // 1. Groq (OpenAI-compatible API; text & JSON mode)
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey && !imageInput) {
    try {
      const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
      const res = await postJsonWithCa(
        "https://api.groq.com/openai/v1/chat/completions",
        { Authorization: `Bearer ${groqKey}` },
        {
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userText },
          ],
          temperature,
        }
      );

      if (res.status >= 200 && res.status < 300) {
        const outer = JSON.parse(res.body);
        const content = outer?.choices?.[0]?.message?.content;
        if (typeof content === "string" && content.trim().length > 0) {
          const parsed = schema.safeParse(extractJsonObject(content));
          if (parsed.success) {
            return { data: parsed.data, mode: "GROQ" };
          }
        }
      } else {
        console.warn("Groq API non-2xx:", res.status, res.body.slice(0, 300));
      }
    } catch (err) {
      console.warn("Groq API call failed, trying next provider:", err);
    }
  }

  // 2. OpenAI
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      const client = new OpenAI({ apiKey: openAiKey });
      const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = imageInput
        ? [
            { type: "text", text: userText },
            {
              type: "image_url",
              image_url: {
                url: `data:${imageInput.mimeType};base64,${imageInput.base64}`,
              },
            },
          ]
        : [{ type: "text", text: userText }];

      const response = await client.chat.completions.create({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        temperature,
      });

      const content = response.choices[0]?.message?.content;
      if (content) {
        const parsed = schema.safeParse(extractJsonObject(content));
        if (parsed.success) {
          return { data: parsed.data, mode: "OPENAI" };
        }
      }
    } catch (err) {
      console.warn("OpenAI call failed, trying next provider:", err);
    }
  }

  // 3. Gemini
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const genAI = new GoogleGenerativeAI(geminiKey);
      const model = genAI.getGenerativeModel({
        model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
      });
      const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [
        systemPrompt,
        userText,
      ];
      if (imageInput) {
        parts.push({
          inlineData: {
            data: imageInput.base64,
            mimeType: imageInput.mimeType,
          },
        });
      }
      const res = await model.generateContent(parts);
      const parsed = schema.safeParse(extractJsonObject(res.response.text()));
      if (parsed.success) {
        return { data: parsed.data, mode: "GEMINI" };
      }
    } catch (err) {
      console.warn("Gemini call failed, falling back to mock:", err);
    }
  }

  return null;
}
