import * as React from 'react'
import { cn } from '@/lib/utils'

export function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    <label
      className={cn('text-xs font-medium uppercase tracking-wide text-stone-500', className)}
      {...props}
    />
  )
}

export function Separator({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('my-3 h-px w-full bg-stone-200', className)} {...props} />
}
