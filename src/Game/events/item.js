const getItems = "getItems";
const getItem = "getItem";

export default {
  [getItems](dataList, mixin, next) {
    const list = (dataList && dataList.array) || dataList || [];
    list.forEach((item) => this.emit(getItem, item));
    next && next();
  },

  [getItem](data, { $state }, next) {
    const items = $state.save.items || ($state.save.items = {});
    items[data] = (items[data] || 0) + 1;
    next && next();
  },
};
