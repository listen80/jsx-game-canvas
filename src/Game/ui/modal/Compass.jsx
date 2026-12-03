import { createFloorListModal } from "./FloorListModal";

export default createFloorListModal({
  title: "选择楼层",
  width: 11,
  titleY: 0.75,
  gridWidth: 11,
  gridHeight: null,
  gridY: 1.45,
  columns: 3,
  itemWidth: 3,
  itemHeight: 0.8,
  gap: 0.2,
  toggleEvent: "toggleShowCompass",
});
