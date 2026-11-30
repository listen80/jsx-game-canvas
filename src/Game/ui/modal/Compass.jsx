import { createFloorListModal } from "./FloorListModal";

export default createFloorListModal({
  title: "选择楼层",
  width: 11,
  titleY: 0.75,
  gridWidth: 11,
  gridHeight: null,
  itemX: 0.6,
  toggleEvent: "toggleShowCompass",
});
