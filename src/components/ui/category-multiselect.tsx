import * as React from 'react'
import { CheckIcon, ChevronsUpDownIcon, XIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '#/components/ui/command'
import { cn } from '#/lib/utils'

interface Category {
  id: number
  name: string
  icon: string
}

interface CategoryMultiSelectProps {
  categories: Category[]
  selected: number[]
  onChange: (ids: number[]) => void
}

export function CategoryMultiSelect({ categories, selected, onChange }: CategoryMultiSelectProps) {
  const [open, setOpen] = React.useState(false)

  const toggle = (id: number) => {
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  }

  const selectedCategories = categories.filter((c) => selected.includes(c.id))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="flex min-w-40 max-w-72 items-center gap-2 border border-[#2a2a2a] bg-[#0a0a0a] px-3 py-1.5 text-xs text-[#888] transition-colors hover:border-[#3a3a3a] hover:text-[#d4d4d4]">
          <span className="flex-1 truncate text-left">
            {selectedCategories.length === 0
              ? 'All categories'
              : selectedCategories.map((c) => `${c.icon} ${c.name}`).join(', ')}
          </span>
          {selected.length > 0 ? (
            <XIcon
              className="h-3 w-3 shrink-0 text-[#555] hover:text-red-400"
              onClick={(e) => { e.stopPropagation(); onChange([]) }}
            />
          ) : (
            <ChevronsUpDownIcon className="h-3 w-3 shrink-0 opacity-50" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 border-[#2a2a2a] bg-[#0a0a0a] p-0 font-mono" align="start">
        <Command className="bg-transparent">
          <CommandInput
            placeholder="search categories…"
            className="h-8 border-b border-[#2a2a2a] text-xs text-[#888] placeholder:text-[#444]"
          />
          <CommandList>
            <CommandEmpty className="py-4 text-center text-xs text-[#444]">no categories</CommandEmpty>
            <CommandGroup>
              {categories.map((cat) => {
                const isSelected = selected.includes(cat.id)
                return (
                  <CommandItem
                    key={cat.id}
                    value={`${cat.name} ${cat.icon}`}
                    onSelect={() => toggle(cat.id)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 text-xs',
                      isSelected ? 'text-emerald-400' : 'text-[#888]',
                    )}
                  >
                    <span>{cat.icon}</span>
                    <span className="flex-1 truncate">{cat.name}</span>
                    {isSelected && <CheckIcon className="h-3 w-3 shrink-0" />}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
