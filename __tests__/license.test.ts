import { readFileSync } from 'fs'
import { resolve } from 'path'

// Dec 5 2026: the repository is public, and VTeam's code isn't open source. The LICENSE says
// "All rights reserved", and package.json says UNLICENSED (npm's word for "no license granted"),
// so nothing (a new template, a tool that adds MIT by default) quietly grants one.
const root = resolve(__dirname, '..')

it('LICENSE reserves all rights', () => {
  const text = readFileSync(resolve(root, 'LICENSE'), 'utf8')
  expect(text).toMatch(/All rights reserved\./)
  expect(text).not.toMatch(/\b(MIT|Apache|GPL|BSD|Mozilla|Creative Commons)\b/i)
})

it('package.json grants no license', () => {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  expect(pkg.license).toBe('UNLICENSED')
})
