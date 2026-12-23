import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import './styles.css'
import './boards/reports.css'

createApp(App).use(router).mount('#app')
