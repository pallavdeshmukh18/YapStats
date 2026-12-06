// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { Plot } from '../components/Charts'
afterEach(cleanup)
it('renders a visible marker for a single nonzero timeline observation', async () => {
  const { container } = render(<Plot title="Single observed date" data={[{ name: '2026-02-17', count: 1 }]}/>)
  expect(screen.getByText('1 messages', { selector: 'figcaption strong' })).toBeInTheDocument()
  await waitFor(() => expect(container.querySelector('.recharts-area-dot')).not.toBeNull())
})
