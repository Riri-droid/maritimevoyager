import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import CreateRoute from './pages/CreateRoute'
import About from './pages/About'
import './App.css'

function App() {
  return (
    <div className="app">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<CreateRoute />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
