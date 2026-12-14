import { PANEL, SECTION_FONT } from '@/ui/modal/theme'

// 表头金色、表体浅色，所有使用 Table 的面板自动继承同一套文字风格。
const DEFAULT_TITLE_STYLE = { font: SECTION_FONT, textAlign: 'center', fillStyle: PANEL.gold }
const DEFAULT_BODY_STYLE = { font: SECTION_FONT, textAlign: 'center', fillStyle: PANEL.text }

export default {
  renderHeader (columns, startY, headerStep, titleStyle) {
    let x = 0
    return columns.map((column) => {
      const { title, width = 1 } = column
      const cellX = x
      x += width
      return (
        <view
          position={{ x: cellX, y: startY }}
          size={{ width, height: headerStep }}
        >
          {title != null && title !== ''
            ? (
            <view
              text={title}
              size={{ width, height: headerStep }}
              style={{ ...DEFAULT_TITLE_STYLE, ...titleStyle }}
            />
              )
            : null}
        </view>
      )
    })
  },

  render () {
    const {
      dataSource,
      columns,
      dataExtra,
      rowStep = 1,
      startY = 0,
      showHeader = false,
      headerStep = 1,
      titleStyle,
    } = this.props
    const hasHeader =
      showHeader &&
      columns.some(({ title }) => title != null && title !== '')
    const rowsStartY = startY + (hasHeader ? headerStep : 0)

    return (
      <view {...this.props}>
        {hasHeader
          ? this.renderHeader(columns, startY, headerStep, titleStyle)
          : null}
        {dataSource.map((rowData, rowIndex) => {
          let x = 0
          return columns.map((column, columnIndex) => {
            const { dataIndex, width = 1, height = 1, render } = column
            const cellX = x
            x += width
            return (
              <view
                position={{ x: cellX, y: rowsStartY + rowIndex * rowStep }}
                size={{ width, height }}
              >
                {render
                  ? (
                      render.call(this, {
                        rowData,
                        rowIndex,
                        columnIndex,
                        column,
                        dataExtra,
                      })
                    )
                  : (
                  <view text={rowData[dataIndex]} style={DEFAULT_BODY_STYLE}></view>
                    )}
              </view>
            )
          })
        })}
      </view>
    )
  },
}
