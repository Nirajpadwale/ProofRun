import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const orders = await prisma.order.findMany({
      where: { organizationId: user.organizationId },
      include: { customer: true },
      orderBy: { orderNumber: "asc" },
    });

    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        productName: o.productName,
        productCategory: o.productCategory,
        orderAmount: o.orderAmount,
        currency: o.currency,
        paymentMethod: o.paymentMethod,
        purchaseDate: o.purchaseDate,
        deliveryDate: o.deliveryDate,
        customerName: o.customer.name,
        customerEmail: o.customer.email,
      })),
    });
  } catch (err) {
    console.error("GET /api/refunds/orders error:", err);
    return NextResponse.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}
