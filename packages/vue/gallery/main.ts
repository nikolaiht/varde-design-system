// What an application loads, in the order it loads it: the tokens, then the base styles. The
// styles the components share come with the components, from the library entry.
import '@varde/tokens/tokens.css'
import '@varde/tokens/base.css'
import { createApp } from 'vue'
import Gallery from './Gallery.vue'

createApp(Gallery).mount('#app')
