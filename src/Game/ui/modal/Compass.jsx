import { createFloorListModal } from "@/ui/modal/FloorListModal";

export default createFloorListModal({
  title: "选择楼层",
  width: 11,
  gridWidth: 11,
  gridHeight: null,
  gridY: 1.8,
  columns: 3,
  itemWidth: 3,
  itemHeight: 0.7,
  gap: 0.15,
  toggleEvent: "toggleShowCompass",
});
