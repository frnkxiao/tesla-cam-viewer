import React, { useRef } from 'react'

function FileInput({ onFilesSelected }) {
  const fileInputRef = useRef(null)

  const handleFileChange = (event) => {
    const files = event.target.files
    if (files && files.length > 0) {
      onFilesSelected(files)
    }
  }

  const handleDrop = (event) => {
    event.preventDefault()
    const files = event.dataTransfer.files
    if (files && files.length > 0) {
      onFilesSelected(files)
    }
  }

  const handleDragOver = (event) => {
    event.preventDefault()
  }

  const handleClick = () => {
    fileInputRef.current?.click()
  }

  return (
    <div className="file-input">
      <div
        onClick={handleClick}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        style={{
          border: '2px dashed rgba(255, 255, 255, 0.3)',
          borderRadius: '8px',
          padding: '40px',
          textAlign: 'center',
          cursor: 'pointer',
          transition: 'all 0.3s ease',
          background: 'rgba(255, 255, 255, 0.05)'
        }}
        onMouseEnter={(e) => {
          e.target.style.borderColor = '#00d4ff'
          e.target.style.background = 'rgba(0, 212, 255, 0.1)'
        }}
        onMouseLeave={(e) => {
          e.target.style.borderColor = 'rgba(255, 255, 255, 0.3)'
          e.target.style.background = 'rgba(255, 255, 255, 0.05)'
        }}
      >
        <div style={{ fontSize: '3rem', marginBottom: '20px' }}>📹</div>
        <h3 style={{ marginBottom: '10px', color: '#00d4ff' }}>
          Select Tesla Video Files
        </h3>
        <p style={{ color: '#888', marginBottom: '20px' }}>
          Drag and drop files here or click to browse
        </p>
        <p style={{ fontSize: '0.9rem', color: '#666' }}>
          Supported format: YYYY-MM-DD_HH-MM-SS-{'{camera_type}'}.mp4
        </p>
        <p style={{ fontSize: '0.9rem', color: '#666' }}>
          Cameras: front, back, left_repeater, right_repeater
        </p>
      </div>
      
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp4"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
    </div>
  )
}

export default FileInput 