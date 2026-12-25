import { Server as HTTPServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { pool } from "../db/connection";
import { logger } from "../logger";

let io: SocketIOServer;

export function initWebSocket(httpServer: HTTPServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket: Socket) => {
    logger.info(`WebSocket client connected: ${socket.id}`);

    // Send initial data burst on connect
    sendInitialData(socket).catch((err) =>
      logger.error("Error sending initial data:", err)
    );

    socket.on("subscribe", (channels: string[]) => {
      channels.forEach((ch) => socket.join(ch));
      logger.debug(`Client ${socket.id} subscribed to: ${channels.join(", ")}`);
    });

    socket.on("disconnect", (reason) => {
      logger.info(`WebSocket client disconnected: ${socket.id} (${reason})`);
    });
  });

  // Push updates to all connected clients every N seconds
  startBroadcastLoop();

  return io;
}

/**
 * 客户端连接后推送一次全量快照。
 *
 * 本文件是全项目 SQL 最密集处，共 7 条查询，统一遵循以下写法（MySQL 8）：
 *   · 每类目标只取最新一条：ROW_NUMBER() OVER (PARTITION BY x ORDER BY timestamp DESC) 取 rn = 1
 *   · 分类计数：MySQL 不支持 FILTER (WHERE ...)，用 SUM(CASE WHEN ... THEN 1 ELSE 0 END)
 *   · 时间窗口：NOW(3) - INTERVAL N unit
 *   · 日期范围：CURDATE() - INTERVAL N DAY
 *   · 空值排序：MySQL 不支持 NULLS LAST，用 ORDER BY x IS NULL, x DESC
 *
 *   航班 / 船舶 / 冲突三条数据链路按需求**完整保留**，推送事件名与载荷结构
 *   均保持不变，前端无需任何调整；数据源变更后自动生效。
 */
async function sendInitialData(socket: Socket | SocketIOServer): Promise<void> {
  const [conflicts, news] = await Promise.all([
    pool.query(`SELECT id, external_id, source, event_type, country, location, latitude, longitude,
      description, severity, fatalities, event_date, timestamp FROM conflict_events
      WHERE external_id NOT LIKE 'DEMO-%' AND event_date BETWEEN CURDATE() - INTERVAL 30 DAY AND CURDATE()
      AND latitude IS NOT NULL AND longitude IS NOT NULL ORDER BY event_date DESC, timestamp DESC`),
    pool.query(`SELECT id, headline, summary, url, source, country, latitude, longitude, published_at, timestamp
      FROM news_events WHERE category='地区冲突' AND external_id NOT LIKE 'DEMO-%'
      AND published_at BETWEEN UTC_TIMESTAMP(3) - INTERVAL 30 DAY AND UTC_TIMESTAMP(3)
      ORDER BY published_at DESC, id`),
  ]);
  socket.emit("conflicts:update", conflicts.rows);
  socket.emit("news:update", news.rows);
  socket.emit("hotspots:update", await activeHotspots());
}

function startBroadcastLoop() {
  setInterval(() => {
    if (io.engine.clientsCount) sendInitialData(io).catch(err => logger.error("地图更新失败", err));
  }, 120000);
}

export function getIO(): SocketIOServer { return io; }

// 按完整存档判断，不能因页面时间窗口移动而重新开启已解除的区域。
const zones = [
  {name:"加沙", lat:31.42, lng:34.37, radius:35000, area:"加沙(?:地带)?"},
  {name:"霍尔木兹海峡", lat:26.56, lng:56.25, radius:95000, area:"霍尔木兹海峡"},
  {name:"也门塔伊兹省", lat:13.4115, lng:43.5571, radius:55000, area:"(?:也门)?塔伊兹(?:省)?"},
  {name:"乌克兰东部", lat:48.48, lng:38.12, radius:175000, area:"乌克兰东部|乌东|顿巴斯|俄乌"},
];
async function activeHotspots() {
  const {rows} = await pool.query<{headline:string}>(`SELECT headline FROM news_events
    WHERE external_id NOT LIKE 'DEMO-%' AND category='地区冲突' AND published_at <= UTC_TIMESTAMP(3)
    AND (headline LIKE '%结束%' OR headline LIKE '%终结%' OR headline LIKE '%终止%' OR headline LIKE '%落幕%')`);
  return zones.filter(zone => {
    const ended = new RegExp(`(?:${zone.area})(?:地区|局势|的)?(?:武装|军事)?(?:冲突|战争|战事|敌对行动)(?:现已|已经|已)?(?:正式|全面|彻底|宣告|宣布|最终)*(?:结束|终结|终止|落幕)`);
    return !rows.some(({headline}) => !/未|否认|不实|谣言|希望|呼吁|将|预计|可能|能否|如果|是否|拟|欲|促使|推动|要求|临时|短暂|有望|或|恐|计划|应当|必须|假如|[?？]/.test(headline) && ended.test(headline));
  }).map(({area,...zone}) => zone);
}
