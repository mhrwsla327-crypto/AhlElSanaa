import { Router, type IRouter, type RequestHandler } from "express";
import { getAuth } from "@clerk/express";
import {
  CreateOrderBody,
  ListOrdersQueryParams,
  UpdateOrderStatusBody,
  UpdateOrderStatusParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const requireAuth: RequestHandler = (req, res, next) => {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
};

type OrderRecord = {
  id: string;
  serviceName: string;
  clientName: string;
  tradesmanName: string | null;
  address: string;
  description: string;
  status: string;
  createdAt: string;
  visitTime: string;
  totalPrice: number;
  distance: string | null;
};

const services = [
  { id: "plumbing", name: "سباكة", icon: "Droplets", description: "تسريب، تركيب وإصلاح المواسير", priceFrom: 120, active: true, accent: "blue" },
  { id: "electricity", name: "كهرباء", icon: "Zap", description: "أعطال وتركيبات كهربائية آمنة", priceFrom: 100, active: true, accent: "amber" },
  { id: "ac", name: "تكييف وتبريد", icon: "Wind", description: "صيانة وتنظيف وتركيب المكيفات", priceFrom: 180, active: true, accent: "cyan" },
  { id: "carpentry", name: "نجارة", icon: "Hammer", description: "أثاث، أبواب وإصلاحات خشبية", priceFrom: 150, active: true, accent: "orange" },
  { id: "painting", name: "دهانات", icon: "Paintbrush", description: "دهان وتجديد الجدران باحتراف", priceFrom: 250, active: true, accent: "violet" },
  { id: "appliances", name: "أجهزة منزلية", icon: "Refrigerator", description: "فحص وإصلاح الأجهزة المنزلية", priceFrom: 140, active: true, accent: "emerald" },
];

let orders: OrderRecord[] = [
  {
    id: "ORD-2408",
    serviceName: "صيانة تكييف",
    clientName: "محمد أحمد",
    tradesmanName: "أحمد حسن",
    address: "مدينة نصر، القاهرة",
    description: "المكيف لا يبرد منذ يومين",
    status: "in_progress",
    createdAt: "منذ 25 دقيقة",
    visitTime: "اليوم، 05:00 م",
    totalPrice: 320,
    distance: "1.8 كم",
  },
  {
    id: "ORD-2407",
    serviceName: "إصلاح تسريب مياه",
    clientName: "سارة محمود",
    tradesmanName: "ياسر علي",
    address: "المعادي، القاهرة",
    description: "تسريب تحت حوض المطبخ",
    status: "completed",
    createdAt: "أمس",
    visitTime: "أمس، 07:30 م",
    totalPrice: 185,
    distance: "4.2 كم",
  },
  {
    id: "ORD-2406",
    serviceName: "تركيب نجفة",
    clientName: "خالد سمير",
    tradesmanName: null,
    address: "الرحاب، القاهرة",
    description: "تركيب نجفة في غرفة المعيشة",
    status: "pending",
    createdAt: "منذ ساعتين",
    visitTime: "اليوم، 08:00 م",
    totalPrice: 120,
    distance: "6.1 كم",
  },
];

router.get("/dashboard", (_req, res) => {
  const completed = orders.filter((order) => order.status === "completed");
  res.json({
    totalOrders: 1284,
    activeOrders: orders.filter((order) => !["completed", "cancelled"].includes(order.status)).length + 3,
    completedOrders: 1172,
    totalRevenue: 184560,
    pendingApprovals: 12,
    recentOrders: orders.slice(0, 3),
  });
});

router.get("/services", (_req, res) => res.json(services));

router.get("/orders", requireAuth, (req, res) => {
  const parsed = ListOrdersQueryParams.safeParse(req.query);
  const status = parsed.success ? parsed.data.status : undefined;
  const filtered = status ? orders.filter((order) => order.status === status) : orders;
  res.json(filtered);
});

router.post("/orders", requireAuth, (req, res) => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "بيانات الطلب غير مكتملة" });
    return;
  }
  const order = {
    id: `ORD-${Math.floor(2400 + Math.random() * 500)}`,
    serviceName: parsed.data.serviceName,
    clientName: parsed.data.clientName || "محمد أحمد",
    tradesmanName: null,
    address: parsed.data.address,
    description: parsed.data.description,
    status: "pending",
    createdAt: "الآن",
    visitTime: parsed.data.visitTime,
    totalPrice: 0,
    distance: null,
  };
  orders = [order, ...orders];
  res.status(201).json(order);
});

router.patch("/orders/:id/status", requireAuth, (req, res) => {
  const params = UpdateOrderStatusParams.safeParse(req.params);
  const body = UpdateOrderStatusBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "حالة الطلب غير صالحة" });
    return;
  }
  const order = orders.find((item) => item.id === params.data.id);
  if (!order) {
    res.status(404).json({ error: "الطلب غير موجود" });
    return;
  }
  order.status = body.data.status;
  res.json(order);
});

export default router;