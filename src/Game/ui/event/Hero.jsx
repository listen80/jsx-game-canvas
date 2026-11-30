export default {
  render() {
    const { heroView, heroFrame = 0, save } = this.$state;
    const sy = save.position.sy || 0;
    return (
      <view
        image="Characters/hero.png"
        position={heroView || save.position}
        sposition={{ sx: heroFrame, sy }}
        size={{ width: 1, height: 1 }}
      ></view>
    );
  },
};
