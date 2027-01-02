import { DecorateList } from './components/Decorates/index'
import { HeadingList } from './components/Heading/index'
import { LayoutList } from './components/Layout/index'
import { ChartList } from './components/Charts/index'
import {
  PackagesCategoryEnum,
  type ComponentConfig,
  type FenceComponent,
  type PackagesType,
} from './index.d'

export const packagesList: PackagesType = {
  [PackagesCategoryEnum.DECORATES]: DecorateList,
  [PackagesCategoryEnum.HEADINGS]: HeadingList,
  [PackagesCategoryEnum.LAYOUT]: LayoutList,
  [PackagesCategoryEnum.CHARTS]: ChartList,
  [PackagesCategoryEnum.COLLECTION]: [],
}

export const packagesComponentList: ComponentConfig[] = [
  ...DecorateList,
  ...HeadingList,
  ...LayoutList,
  ...ChartList,
]

export const componentCount = packagesComponentList.length

const fenceComponentMap = new Map<string, FenceComponent>()
for (const item of packagesComponentList) {
  if (item.fence) {
    fenceComponentMap.set(item.key, item)
  }
}

export function findFenceComponent(key: string): FenceComponent | undefined {
  return fenceComponentMap.get(key)
}

export function findComponent(key: string): ComponentConfig | undefined {
  return packagesComponentList.find((item) => item.key === key)
}

export const PANEL_CATEGORIES: Array<{ key: PackagesCategoryEnum; label: string }> = [
  { key: PackagesCategoryEnum.HEADINGS, label: '标题' },
  { key: PackagesCategoryEnum.LAYOUT, label: '布局' },
  { key: PackagesCategoryEnum.DECORATES, label: '小组件' },
  { key: PackagesCategoryEnum.CHARTS, label: '图表' },
]
