import electronBuilder from 'electron-builder'

// Electron-hosted Node must treat build archives as ordinary files.
if (process.versions.electron) process.noAsar = true

const artifacts = await electronBuilder.build({
  win: ['portable'],
  x64: true,
  config: 'electron-builder.yml',
  publish: 'never',
})

for (const artifact of artifacts) console.log(`Desktop artifact: ${artifact}`)
