import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { ComponentProps } from 'react'

export const buttonStyle=cva('button',{
  variants:{variant:{primary:'button-primary',outline:'button-outline',ghost:'button-ghost',danger:'button-danger'},size:{normal:'',small:'button-small'}},
  defaultVariants:{variant:'primary',size:'normal'},
})

export function Button({className,variant,size,asChild=false,...props}:ComponentProps<'button'> & VariantProps<typeof buttonStyle> & {asChild?:boolean}) {
  const Element=asChild ? Slot : 'button'
  return <Element className={twMerge(clsx(buttonStyle({variant,size}),className))} {...props}/>
}
