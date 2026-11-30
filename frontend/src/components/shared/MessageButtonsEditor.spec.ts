// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'
import { createI18n } from 'vue-i18n'
import MessageButtonsEditor from './MessageButtonsEditor.vue'

let app: App | undefined

afterEach(() => {
  app?.unmount()
  vi.unstubAllGlobals()
})

function mountEditor() {
  const container = document.createElement('div')
  const onUpdateButtons = vi.fn()
  app = createApp(MessageButtonsEditor, {
    buttons: [{ id: 'btn_1', title: 'Open', type: 'flow' }],
    allowedTypes: ['reply', 'url', 'flow'],
    'onUpdate:buttons': onUpdateButtons,
  })
  app.use(createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: { common: { delete: 'Delete', loading: 'Loading', retry: 'Retry' } } },
    missingWarn: false,
  }))
  app.mount(container)
  return { container, onUpdateButtons }
}

it('offers published flows from the API response envelope', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({
    status: 'success',
    data: {
      flows: [{ meta_flow_id: '123456', name: 'Contact form', status: 'PUBLISHED' }],
      total: 1,
      page: 1,
      limit: 100,
    },
  }))
  vi.stubGlobal('fetch', fetch)
  const { container, onUpdateButtons } = mountEditor()
  const select = container.querySelector('select')!

  await vi.waitFor(() => expect(select.options[1]?.textContent).toBe('Contact form'))
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/flows?status=PUBLISHED'), expect.any(Object))
  expect(container.textContent).not.toContain('No published flows available')

  select.value = '123456'
  select.dispatchEvent(new Event('change'))
  expect(onUpdateButtons).toHaveBeenCalledWith([
    { id: 'btn_1', title: 'Open', type: 'flow', flow_id: '123456' },
  ])
})

it('shows a loading failure separately from a successful empty list and supports retry', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ status: 'error' }, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ status: 'success', data: { flows: [], total: 0 } }))
  vi.stubGlobal('fetch', fetch)

  const { container } = mountEditor()
  expect(container.querySelector('[role="status"]')?.textContent).toBe('Loading')
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load published flows.'))
  expect(container.textContent).not.toContain('No published flows available')

  const retry = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Retry')
  retry!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('No published flows available'))
  expect(fetch).toHaveBeenCalledTimes(2)
})
