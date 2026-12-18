import { encodeToMp3 } from '../utils/mp3'

self.onmessage = ({ data }) => self.postMessage(encodeToMp3(data))
