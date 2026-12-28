export enum ChartFrameEnum {
  ECHARTS = 'echarts',
  NAIVE_UI = 'naiveUI',
  COMMON = 'common',
  STATIC = 'static',
}

export type ConfigType = {
  key: string
  chartKey: string
  conKey: string
  title: string
  category: string
  categoryName: string
  package: string
  chartFrame?: ChartFrameEnum
  image?: string
  option?: any
  render?: any
  styles?: any
  [key: string]: any
}

export enum PackagesCategoryEnum {
  DECORATES = 'Decorates',
  HEADINGS = 'Headings',
  CHARTS = 'Charts',
  COLLECTION = 'Collection',
}

export enum PackagesCategoryName {
  DECORATES = '小组件',
  HEADINGS = '标题',
  CHARTS = '图表',
  COLLECTION = '收藏',
}

export enum FetchComFlagType {
  VIEW,
  CONFIG,
}

export type PackagesType = {
  [PackagesCategoryEnum.DECORATES]: ConfigType[]
  [PackagesCategoryEnum.HEADINGS]: ConfigType[]
  [PackagesCategoryEnum.CHARTS]: ConfigType[]
  [PackagesCategoryEnum.COLLECTION]: ConfigType[]
}
