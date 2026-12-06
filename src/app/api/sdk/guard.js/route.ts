import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  const scriptBody = `
(function (global) {
  var currentScript = document.currentScript;
  var defaultKey = currentScript ? currentScript.getAttribute("data-proofrun-key") || "" : "";
  var baseUrl = "${origin}";

  async function verify(options) {
    var apiKey = (options && options.apiKey) || defaultKey;
    if (!apiKey) throw new Error("ProofRunGuard: Missing API key.");

    var headers = { "x-api-key": apiKey };
    var body;
    if (options.file) {
      body = new FormData();
      body.append("module", options.module);
      body.append("externalRefId", options.externalRefId || "");
      body.append("callbackUrl", options.callbackUrl || "");
      body.append("sourceSiteUrl", window.location.href);
      body.append("payload", JSON.stringify(options.payload || {}));
      body.append("file", options.file);
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({
        module: options.module,
        externalRefId: options.externalRefId || "",
        callbackUrl: options.callbackUrl || "",
        sourceSiteUrl: window.location.href,
        payload: options.payload || {}
      });
    }

    var res = await fetch(baseUrl + "/api/v1/verify", {
      method: "POST",
      headers: headers,
      body: body
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || "Verification request failed");
    if (typeof options.onDecision === "function") options.onDecision(data);
    return data;
  }

  async function checkStatus(requestId, apiKey) {
    var res = await fetch(baseUrl + "/api/v1/requests/" + encodeURIComponent(requestId), {
      headers: { "x-api-key": apiKey || defaultKey }
    });
    return res.json();
  }

  // Zero-code HTML form auto-interception: add data-proofrun-module="INVOICE_PAYMENT|CUSTOMER_REFUND|CRM_UPDATE"
  document.addEventListener("submit", async function (e) {
    var form = e.target;
    if (!form || !form.getAttribute) return;
    var mod = form.getAttribute("data-proofrun-module");
    if (!mod) return;
    e.preventDefault();

    var fd = new FormData(form);
    var file = fd.get("file");
    var payload = {};
    fd.forEach(function (v, k) {
      if (k !== "file") payload[k] = v;
    });

    try {
      var result = await verify({ module: mod, file: file instanceof File ? file : null, payload: payload });
      form.dispatchEvent(new CustomEvent("proofrun:decision", { detail: result, bubbles: true }));
    } catch (err) {
      form.dispatchEvent(new CustomEvent("proofrun:error", { detail: { error: err.message }, bubbles: true }));
    }
  });

  global.ProofRunGuard = {
    verify: verify,
    checkStatus: checkStatus
  };
})(window);
`;

  return new NextResponse(scriptBody.trim(), {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
}
