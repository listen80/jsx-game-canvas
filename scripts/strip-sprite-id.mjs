// 一次性数据迁移：清理 Sprite/*.json 条目里与外层 key 重复的 id 字段。
// key 本身即资源 id，Loader 按 Object.keys 取 id，条目内 id 属冗余；
// terrains.json 的 tileId 源码零引用，一并删除。重跑幂等。
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "public", "Sprite");
const files = ["icons", "npcs", "animates", "items", "enemys", "boss", "terrains"];

for (const f of files) {
  const p = path.join(dir, `${f}.json`);
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const key of Object.keys(data)) {
    const row = data[key];
    if (row && typeof row === "object") {
      delete row.id;
      if (f === "terrains") delete row.tileId;
    }
  }
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`stripped: ${f}.json`);
}
