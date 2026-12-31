import type { ExtendedProperties } from '@/types/markdown'

export enum PackagesCategoryEnum {
  DECORATES = 'Decorates',
  HEADINGS = 'Headings',
  LAYOUT = 'Layout',
  CHARTS = 'Charts',
  COLLECTION = 'Collection',
}

export type StyleProperties = Record<string, string>

export type StyleMap = Record<string, Record<string, string>>

export type FenceRenderContext = {
  key: string
  text: string
  baseStyle: ExtendedProperties
  style: (...names: string[]) => string
  parseMarkdown: (markdown: string) => string
}

export type ComponentBase = {
  key: string
  title: string
  category: string
  categoryName: string
  package: PackagesCategoryEnum
  keywords?: string[]
  diagramType?: string
  insert: string
}

export type FenceComponent = ComponentBase & {
  fence: true
  styles: StyleMap
  render: (ctx: FenceRenderContext) => string
}

export type SnippetComponent = ComponentBase & {
  fence: false
}

export type ComponentConfig = FenceComponent | SnippetComponent

export type PackagesType = {
  [PackagesCategoryEnum.DECORATES]: ComponentConfig[]
  [PackagesCategoryEnum.HEADINGS]: ComponentConfig[]
  [PackagesCategoryEnum.LAYOUT]: ComponentConfig[]
  [PackagesCategoryEnum.CHARTS]: ComponentConfig[]
  [PackagesCategoryEnum.COLLECTION]: ComponentConfig[]
}
