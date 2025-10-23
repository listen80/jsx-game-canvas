export default {
  render() {
    const { render, data, columns = 1, ...others } = this.props;
    return (
      <view {...others}>
        {data.map((el, index) => {
          const rowIndex = index % columns;
          const columnIndex = (index / columns) | 0;
          return render(el, { rowIndex, columnIndex, x: rowIndex, y: columnIndex });
        })}
      </view>
    );
  },
};
