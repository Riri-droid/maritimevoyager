import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import ExistingRoutes from './pages/ExistingRoutes'
import CreateRoute from './pages/CreateRoute'
import About from './pages/About'
import './App.css'

function App() {
  return (
    <div className="app">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Navigate to="/existing-routes" replace />} />
          <Route path="/existing-routes" element={<ExistingRoutes />} />
          <Route path="/create-route" element={<CreateRoute />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
