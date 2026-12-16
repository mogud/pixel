// 浏览器控件与 Lin 编辑器之间的标量接口，字段顺序也用于草稿持久化。
import * as studio from '../build/studio.mjs'

export const fields = ['mode', 'size', 'strength', 'brightness', 'contrast', 'saturation', 'opacity', 'palette', 'count']
export const action = {
  undo: 50, redo: 51, reset: 52, resetTone: 53, commit: 54, cancel: 55, remove: 56, add: 57,
  view: 60, split: 61, engine: 62, past: 70, future: 71
}
export const get = key => studio.Read(action[key] ?? fields.indexOf(key))
export const edit = (key, value = 0, commit = true) =>
  studio.Edit(typeof key === 'number' ? key : (action[key] ?? fields.indexOf(key)), value, Number(commit))

export function settings(mode) {
  const read = mode == null ? studio.Read : key => studio.DefaultValue(mode, key)
  const result = Object.fromEntries(fields.map((name, i) => [name, read(i)]))
  result.colors = result.palette === 0 ? [] : Array.from({ length: result.count }, (_, i) => read(10 + i))
  return result
}

export function openDocument(config, engine) {
  studio.Open()
  if (config) {
    for (const [i, name] of fields.entries()) {
      if (Number.isInteger(config[name])) studio.Restore(i, config[name])
    }
    if (get('palette') === 8 && Array.isArray(config.colors)) {
      config.colors.slice(0, get('count')).forEach((rgb, i) => studio.Restore(10 + i, rgb))
    }
  }
  studio.Restore(action.engine, engine)
  studio.Ready()
}

export { studio }
