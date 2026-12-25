// Run from project root: Get-Content scripts/import-history.cjs -Raw -Encoding utf8 | docker compose exec -T backend node -
const {pool}=require('./dist/db/connection');
const {createHash}=require('node:crypto');
const input=require('./data/history-import.json');
(async()=>{
 const {rows:[{start,now}]}=await pool.query('SELECT UTC_TIMESTAMP(3) - INTERVAL 6 MONTH AS start, UTC_TIMESTAMP(3) AS now');
 const unique=new Map();
 for(const d of input){
   const dt=new Date(d.publishedAt);
   if(dt<start || dt>now)continue;
   const domain=new URL(d.url).hostname;
   if(!Number.isFinite(+dt)||!d.title||!d.summary||!d.place||!d.url.startsWith('https://')||
      !Number.isFinite(d.latitude)||!Number.isFinite(d.longitude)||Math.abs(d.latitude)>90||Math.abs(d.longitude)>180||
      !((domain==='www.chinanews.com.cn'&&d.source==='中新网')||(domain==='news.un.org'&&d.source==='联合国新闻')))throw Error('Invalid history record');
   unique.set(d.url,['news-'+createHash('sha1').update(d.url).digest('hex'),d.title,d.summary,d.url,d.source,'地区冲突','zh',d.place,d.latitude,d.longitude,dt,`POINT(${d.longitude} ${d.latitude})`]);
 }
 if(!unique.size) throw Error('No reports in the six-month window');
 const values=Array.from(unique.values());
 await pool.query(`INSERT INTO news_events(external_id,headline,summary,url,source,category,language,country,latitude,longitude,published_at,geom) VALUES ${values.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,ST_GeomFromText(?))').join(',')} ON DUPLICATE KEY UPDATE country=VALUES(country),latitude=VALUES(latitude),longitude=VALUES(longitude),geom=VALUES(geom),category=VALUES(category),source=VALUES(source),summary=COALESCE(NULLIF(summary,''),VALUES(summary))`,values.flat());
 console.log('imported or matched',values.length);
 console.log((await pool.query(`SELECT source, COUNT(*) n, MIN(published_at) firstDate,MAX(published_at) lastDate, SUM(published_at>=UTC_TIMESTAMP()-INTERVAL 30 DAY) onMap FROM news_events WHERE category='地区冲突' AND published_at BETWEEN UTC_TIMESTAMP()-INTERVAL 6 MONTH AND UTC_TIMESTAMP() GROUP BY source`)).rows);
})().catch(e=>{console.error(e.code||e.message);process.exitCode=1}).finally(()=>pool.end());
