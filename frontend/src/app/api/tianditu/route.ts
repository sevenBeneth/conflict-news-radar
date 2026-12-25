export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const key = process.env.TIANDITU_KEY?.trim();
  if (!key) return new Response("未配置天地图", {status: 503});
  const params = new URL(req.url).searchParams;
  const layer = params.get("layer") || "";
  const [x,y,z] = ["x","y","z"].map(k => Number(params.get(k) ?? NaN));
  if (!/^(vec|cva|img|cia|ter|cta)$/.test(layer) || ![x,y,z].every(Number.isInteger) ||
      z < 1 || z > 18 || x < 0 || y < 0 || x >= 2**z || y >= 2**z) return new Response(null,{status:400});
  const query = new URLSearchParams({SERVICE:"WMTS", REQUEST:"GetTile", VERSION:"1.0.0", LAYER:layer,
    STYLE:"default", TILEMATRIXSET:"w", FORMAT:"tiles", TILECOL:String(x), TILEROW:String(y), TILEMATRIX:String(z), tk:key});
  try {
    const response = await fetch(`https://t${(x+y)%8}.tianditu.gov.cn/${layer}_w/wmts?${query}`, {
      headers: {"User-Agent":"CNR-MapServer/1.0"}, redirect:"error", cache:"no-store", signal:AbortSignal.timeout(8000)
    });
    // 天地图影像和地形瓦片返回 image/jpg，转为标准 JPEG 类型再校验。
    const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const type = mime === "image/jpg" ? "image/jpeg" : mime || "";
    if (!response.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) {
      await response.body?.cancel();
      return new Response(null,{status: [401,403,429].includes(response.status) ? response.status : 502});
    }
    return new Response(response.body, {headers:{"Content-Type":type,"Cache-Control":"private, max-age=3600"}});
  } catch { return new Response(null, {status:502}); }
}
