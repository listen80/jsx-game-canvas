export default {
  render() {
    return (
      <view
        onClick={console.log}
        style={{ font: "18px 楷体" }}
        position={{ x: 1, y: 1 }}
        textAlign='center'
        size={{ width: 20, height: 10 }}
        bgColor='red'
      >
        wrapContent
        <view
          position={{ x: 1, y: 1 }}
          style={{ font: "22px 楷体" }}
          bgColor='blue'
          size={{ width: 5, height: 3 }}
          onClick={console.log}
        >
          textProps
          <view
            position={{ x: 5, y: 1 }}
            size={{ width: 2, height: 2 }}
            bgColor='yellow'
            onClick={console.log}
          >
            yellowyellowyellow
          </view>
        </view>
      </view>
    );
  },

};
