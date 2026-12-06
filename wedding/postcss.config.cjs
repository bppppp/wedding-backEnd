// PostCSS 配置使用 CJS，Vite 通过 postcss-load-config 自动加载。
// 375 设计稿：rootValue = 375 / 10 = 37.5，与 index.html 中的根字号脚本保持一致。
module.exports = {
  plugins: {
    'postcss-pxtorem': {
      rootValue: 37.5,
      unitPrecision: 5,
      propList: ['*'],
      selectorBlackList: ['.keep-px', '.ignore'],
      replace: true,
      mediaQuery: false,
      // <= 1px 保留物理像素，保证 Vant 的 hairline 细边框在高清屏上不模糊
      minPixelValue: 2,
      // Vant 组件样式同样按 375 设计稿编写，必须一起转换；其余依赖排除
      exclude: /node_modules[\\/](?!vant)/i,
    },
  },
}
