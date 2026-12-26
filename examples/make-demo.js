const P=require('../docs/core')
const fs=require('node:fs')
const {channels,rate}=P.sample()
fs.writeFileSync('pauses.wav',P.wav(channels,rate),{flag:'wx'})
