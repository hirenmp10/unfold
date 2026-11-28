// @vitest-environment jsdom
import { render,screen,cleanup } from '@testing-library/react'
import { afterEach,expect,it } from 'vitest'
import { Feedback } from '../../src/components/feedback'
afterEach(cleanup)
it('announces errors and success with different urgency',()=>{
  const view=render(<Feedback notice={{text:'Try again shortly.',error:true}}/>)
  expect(screen.getByRole('alert').textContent).toBe('Try again shortly.')
  view.rerender(<Feedback notice={{text:'Profile saved.',error:false}}/>)
  expect(screen.getByRole('status').textContent).toBe('Profile saved.')
  expect(screen.queryByRole('alert')).toBeNull()
})
