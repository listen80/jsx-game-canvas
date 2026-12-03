const DEFAULT_TITLE_STYLE = { font: "16px 楷体", textAlign: "center" };

export default {
  renderHeader(columns, startY, headerStep, titleStyle) {
    let x = 0;
    return columns.map((column) => {
      const { title, width = 1 } = column;
      const cellX = x;
      x += width;
      return (
        <view
          position={{ x: cellX, y: startY }}
          size={{ width, height: headerStep }}
        >
          {title != null && title !== "" ? (
            <view
              text={title}
              size={{ width, height: headerStep }}
              style={{ ...DEFAULT_TITLE_STYLE, ...titleStyle }}
            />
          ) : null}
        </view>
      );
    });
  },

  render() {
    const {
      dataSource,
      columns,
      dataExtra,
      rowStep = 1,
      startY = 0,
      showHeader = false,
      headerStep = 1,
      titleStyle,
    } = this.props;
    const hasHeader =
      showHeader &&
      columns.some(({ title }) => title != null && title !== "");
    const rowsStartY = startY + (hasHeader ? headerStep : 0);

    return (
      <view {...this.props}>
        {hasHeader
          ? this.renderHeader(columns, startY, headerStep, titleStyle)
          : null}
        {dataSource.map((rowData, rowIndex) => {
          let x = 0;
          return columns.map((column, columnIndex) => {
            const { dataIndex, width = 1, height = 1, render } = column;
            const cellX = x;
            x += width;
            return (
              <view
                position={{ x: cellX, y: rowsStartY + rowIndex * rowStep }}
                size={{ width, height }}
              >
                {render ? (
                  render.call(this, {
                    rowData,
                    rowIndex,
                    columnIndex,
                    column,
                    dataExtra,
                  })
                ) : (
                  <view text={rowData[dataIndex]}></view>
                )}
              </view>
            );
          });
        })}
      </view>
    );
  },
};
