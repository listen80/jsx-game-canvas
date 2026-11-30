const getItems = "getItems";
const getItem = "getItem";

export default {
  // 支持两种数据格式：
  //   { yellowKey: 1, blueKey: 2 }  （地图 DSL，MT0 仙子用这种）
  //   ["redKey", "redKey"] / { array: [...] }
  [getItems](dataList, mixin, next) {
    if (dataList && !Array.isArray(dataList) && !dataList.array) {
      const items = mixin.$state.save.items || (mixin.$state.save.items = {});
      Object.entries(dataList).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      const list = (dataList && dataList.array) || dataList || [];
      list.forEach((item) => this.emit(getItem, item));
    }
    next && next();
  },

  // data 可以是字符串（道具名），也可以是 { 名称: 数量 } 单键对象
  [getItem](data, { $state }, next) {
    const items = $state.save.items || ($state.save.items = {});
    if (data && typeof data === "object" && !Array.isArray(data)) {
      Object.entries(data).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      items[data] = (items[data] || 0) + 1;
    }
    next && next();
  },
};
