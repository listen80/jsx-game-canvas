// 根据击败怪物数给出冒险称号，About 与角色档案共用，避免两处文案漂移。
export function rankOf(kills) {
  const count = Number(kills) || 0;
  if (count >= 100) return "塔中王者";
  if (count >= 50) return "身经百战";
  if (count >= 20) return "小试牛刀";
  if (count >= 1) return "初出茅庐";
  return "尚未启程";
}
