import * as React from 'react'
import type { DateRange } from 'react-day-picker'
import { format, parseISO } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { Calendar } from '#/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover'
import { cn } from '#/lib/utils'

interface DateRangePickerProps {
  from: string // ISO YYYY-MM-DD
  to: string   // ISO YYYY-MM-DD
  onFromChange: (d: string) => void
  onToChange: (d: string) => void
  className?: string
}

export function DateRangePicker({ from, to, onFromChange, onToChange, className }: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false)

  const range: DateRange = {
    from: from ? parseISO(from) : undefined,
    to: to ? parseISO(to) : undefined,
  }

  const handleSelect = (r: DateRange | undefined) => {
    if (!r) return
    if (r.from) onFromChange(format(r.from, 'yyyy-MM-dd'))
    if (r.to) {
      onToChange(format(r.to, 'yyyy-MM-dd'))
      setOpen(false)
    } else {
      onToChange('')
    }
  }

  const label =
    range.from && range.to
      ? `${format(range.from, 'MMM d, yyyy')} – ${format(range.to, 'MMM d, yyyy')}`
      : range.from
      ? `${format(range.from, 'MMM d, yyyy')} – …`
      : 'Pick a range'

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            'flex items-center gap-2 border border-[#2a2a2a] bg-[#0a0a0a] px-3 py-1.5 text-xs text-[#888] transition-colors hover:border-[#3a3a3a] hover:text-[#d4d4d4]',
            className,
          )}
        >
          <CalendarIcon className="h-3 w-3 shrink-0" />
          <span className="tabular-nums">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto border-[#2a2a2a] bg-[#0a0a0a] p-0 font-mono"
        align="end"
      >
        <Calendar
          mode="range"
          selected={range}
          onSelect={handleSelect}
          numberOfMonths={2}
          defaultMonth={range.from}
          className="text-[#d4d4d4]"
        />
      </PopoverContent>
    </Popover>
  )
}
