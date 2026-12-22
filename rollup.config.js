import commonjs from '@rollup/plugin-commonjs' // 使用commonjs
import resolve from '@rollup/plugin-node-resolve' // 加载第三方库
import babel from '@rollup/plugin-babel' // 转成es5
import alias from '@rollup/plugin-alias' // 别名

import { terser } from 'rollup-plugin-terser' // 压缩代码
import serve from 'rollup-plugin-serve' // 启动服务

import replace from 'rollup-plugin-replace' // 注入环境变量

const __DEV__ = process.env.NODE_ENV === 'development'
const path = require('path')

const plugins = [
  alias({
    entries: {
      '@': path.resolve('src/Game'),
    },
  }),
  commonjs(),
  resolve({ extensions: ['.ts', '.tsx', '.js', '.jsx'] }),
  replace({ __DEV__ }),
  babel({
    babelHelpers: 'bundled', // 多次使用辅助函数只保留一个  比如 class 在转换成es5时会使用多个辅助函数则只保留一个
  }),
]

if (__DEV__) {
  plugins.push(
    serve({
      open: true,
      port: process.env.PORT || '9008',
      // 入口 HTML 在仓库根，资源在 public/ 下；开发服务根取仓库根。
      contentBase: '.',
    }),
  )
} else {
  plugins.push(terser())
}

export default {
  plugins,
  // Engine 作为运行时外部依赖：打包时不解析、不内联引擎代码，Game.js 里的
  // `import { ... } from "Engine"` 原样保留，由 index.html 的 importmap 在浏览器端
  // 解析（引擎已独立到 jsx-canvas-engine 仓库，产物见其 Pages 地址）。
  external: ['Engine'],
  input: {
    Game: 'src/Game',
  },
  output: {
    dir: 'public/Bundle',
    format: 'es',
    // 生产包不带 sourcemap：.map 一共近 700KB，部署后既拖慢首屏又暴露源码。
    sourcemap: false,
  },
}
