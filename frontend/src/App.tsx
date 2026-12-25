import { useState } from 'react'

function App() {
  const [count, setCount] = useState(0)

  return (
    <div>
      <h1>Streaming Chat UI</h1>
      <button onClick={() => setCount((c) => c + 1)}>count is {count}</button>
    </div>
  )
}

export default App
