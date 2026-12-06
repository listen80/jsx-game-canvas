import {
  isArray,
  isComponent,
  isDisalbedElement,
  isElement,
} from "../utils/type";

export function createNode(createtor, props, ...children) {
  const $parent = this; // 创建的组件
  // class component
  // view node
  return {
    createtor,
    props,
    children,
    get $parent() {
      return $parent;
    },
  };
}

// 供组件内部驱动简单循环动画，例如怪物抽帧。
// interval 沿用旧单位：以 60fps 为基准的帧数（8 ≈ 133ms）；
// 小于 1 表示每次调用都推进，保持战斗箭头等原有视觉不变。
// 内部按真实时间推进，高刷屏不再让动画成倍加速。
export function createLoop(start = 0, end = 1, step = 1, interval = 1, repeat = true) {
  const everyCall = interval < 1
  const intervalMs = everyCall ? 0 : Math.max(1, interval * (1000 / 60))
  let value = start
  let acc = 0
  let last = 0
  return () => {
    const now = performance.now()
    if (!last) last = now
    const delta = Math.min(now - last, 250) // 后台切回时不要一次追太多帧
    last = now
    if (!everyCall) {
      acc += delta
      if (acc < intervalMs) return value
      acc %= intervalMs
    }
    value += step
    if (value > end) {
      value = repeat ? start : end
    }
    return value
  }
}

function createInstance(next) {
  const $instance = Object.create(null);
  const $parent = next.$parent;
  const entries = Object.entries(next.createtor);

  entries.forEach(([key, value]) => {
    if (value.bind) {
      $instance[key] = value.bind($instance);
    }
  });

  $instance.$createElement = createNode;
  $instance.createLoop = createLoop;

  $instance.$config = $parent.$config;
  $instance.$state = $parent.$state;
  $instance.$loader = $parent.$loader;
  $instance.$event = $parent.$event;
  $instance.$sound = $parent.$sound;
  $instance.$render = $parent.$render;

  $instance.props = next.props;
  $instance.children = next.children;

  $instance.onCreate?.();

  // createNode上面生成实例
  next.$instance = $instance;
  next.$node = null;
  renderNode(next);
}

function destroyInstance(pre) {
  // && isBoolean(pre)
  if (!isDisalbedElement(pre)) {
    if (isComponent(pre)) {
      // 组件
      destroyInstance(pre.$node);
      pre.$instance.onDestroy?.();
    } else if (isArray(pre)) {
      pre.forEach((item) => {
        destroyInstance(item);
      });
    } else if (isElement(pre)) {
      // view
      destroyInstance(pre.children);
    }
  }
}

// next
// { createtor, children, }
// createNode上面更新实例

function updateInstance(pre, next) {
  const $instance = pre.$instance;
  next.$instance = $instance;
  next.$node = pre.$node;
  const prevProps = $instance.props;
  $instance.props = next.props;
  // Modal 等容器组件会直接渲染 this.children；不更新就会永远持有
  // 首次创建时的子 vnode（例如 shopId 还是 undefined 的旧 Shop）。
  $instance.children = next.children;
  // 给组件一个响应 props 变化的时机，避免只能在 render() 里轮询副作用
  $instance.onUpdate?.(next.props, prevProps);
  renderNode(next);
}

function renderNode(next) {
  const $node = next.$instance.render?.();
  next.$node = patchNode(next.$node, $node);
}

export function patchNode(preNode, nextNode) {
  // 缓存命中短路：组件 render 返回与上一帧完全相同的 vnode 对象时
  // （EventBlock 的 $renderCache），子树没有任何变化，逐层 identity diff
  // 是纯浪费——这是每帧 patch 开销的最大来源。数组不短路：数组内的组件
  // 需要每帧跑 render（抽帧/状态检查），且当前没有组件缓存数组。
  if (preNode === nextNode && !isArray(nextNode)) {
    return nextNode;
  }
  // undefined null
  // string number
  // array
  // class component
  // view node
  if (isDisalbedElement(nextNode)) {
    destroyInstance(preNode);
  } else if (isElement(nextNode)) {
    if (isElement(preNode)) {
      patchNode(preNode?.children, nextNode.children);
    } else {
      destroyInstance(preNode);
      patchNode(null, nextNode.children);
    }
  } else if (isComponent(nextNode)) {
    if (
      preNode &&
      preNode.createtor === nextNode.createtor &&
      preNode.props?.key === nextNode.props?.key
    ) {
      updateInstance(preNode, nextNode);
    } else {
      destroyInstance(preNode);
      createInstance(nextNode);
    }
  } else if (isArray(nextNode)) {
    nextNode.nodeMap = new Map();
    const preMap = isArray(preNode)
      ? preNode.nodeMap ||
        new Map(preNode.map((child, i) => [child?.props?.key ?? i, child]))
      : null;
    if (!preMap) {
      destroyInstance(preNode);
    }
    for (let i = 0; i < nextNode.length; i++) {
      const nextChildNode = nextNode[i];
      // 用 ?? 而非 ||：key=0 是合法 key，|| 会把它误当成无 key 回退到下标，
      // 位置一变就无法匹配、组件被错误销毁重建（内部 loop / 状态丢失）。
      const key = nextChildNode?.props?.key ?? i;
      nextNode.nodeMap.set(key, nextChildNode);
      patchNode(preMap && preMap.get(key), nextChildNode);
    }
    // 新数组里已消失的 key 必须销毁，否则 onDestroy 不触发，
    // blockRegistry 一类注册表会残留上一批节点。
    if (preMap) {
      preMap.forEach((oldChild, key) => {
        if (!nextNode.nodeMap.has(key)) {
          destroyInstance(oldChild);
        }
      });
    }
  }
  return nextNode;
}
