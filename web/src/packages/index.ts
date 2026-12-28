import { DecorateList } from './components/Decorates/index'
import { HeadingList } from './components/Heading/index'
import { ChartList } from './components/Charts/index'
import { PackagesCategoryEnum, type ConfigType, type PackagesType } from './index.d'

export const packagesList: PackagesType = {
  [PackagesCategoryEnum.DECORATES]: DecorateList,
  [PackagesCategoryEnum.HEADINGS]: HeadingList,
  [PackagesCategoryEnum.CHARTS]: ChartList,
  [PackagesCategoryEnum.COLLECTION]: [],
}

export const packagesComponentList: ConfigType[] = [...DecorateList, ...HeadingList]

export const findComponent = (key: string) => {
  return packagesComponentList.find((item) => item.key === key)
}
