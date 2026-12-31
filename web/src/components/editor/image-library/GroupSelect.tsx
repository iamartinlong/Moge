import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { UploadGroup } from '@/lib/api'
import { cn } from '@/lib/utils'
import { NO_GROUP } from './constants'

export function GroupSelect({
  value,
  onChange,
  groups,
  className,
}: {
  value: string
  onChange: (value: string) => void
  groups: UploadGroup[]
  className?: string
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn('rounded-md', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_GROUP}>未分组</SelectItem>
        {groups.map((group) => (
          <SelectItem key={group.id} value={group.id}>
            {group.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
