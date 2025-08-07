import React, { useRef, useState } from 'react'

function FolderInput({ onVideosOrganized }) {
  const folderInputRef = useRef(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingStatus, setProcessingStatus] = useState('')

  // Parse timestamp from filename
  const parseTimestamp = (filename) => {
    const match = filename.match(/(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})-([^.]+)\.mp4/)
    if (match) {
      const timestamp = match[1]
      const cameraType = match[2]
      return { timestamp, cameraType, isValid: true }
    }
    return { timestamp: null, cameraType: null, isValid: false }
  }

  // Recursively get all files from a directory
  const getAllFiles = async (dirHandle, files = []) => {
    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file') {
        files.push(entry)
      } else if (entry.kind === 'directory') {
        await getAllFiles(entry, files)
      }
    }
    return files
  }

  // Filter and organize video files
  const organizeVideos = (files) => {
    const videoFiles = files.filter(file => 
      file.name.toLowerCase().endsWith('.mp4')
    )

    // Group by timestamp
    const timestampGroups = {}
    
    videoFiles.forEach(file => {
      const { timestamp, cameraType, isValid } = parseTimestamp(file.name)
      
      if (isValid) {
        if (!timestampGroups[timestamp]) {
          timestampGroups[timestamp] = {}
        }
        timestampGroups[timestamp][cameraType] = file
      }
    })

    // Convert to sorted array of timestamp groups
    const sortedGroups = Object.keys(timestampGroups)
      .sort()
      .map(timestamp => ({
        timestamp,
        videos: timestampGroups[timestamp]
      }))

    return sortedGroups
  }

  const handleFolderSelect = async (event) => {
    const files = event.target.files
    if (!files || files.length === 0) return

    setIsProcessing(true)
    setProcessingStatus('Processing files...')

    try {
      // Convert FileList to array and organize
      const fileArray = Array.from(files)
      setProcessingStatus(`Found ${fileArray.length} files, organizing...`)
      
      const organizedVideos = organizeVideos(fileArray)
      
      setProcessingStatus(`Organized into ${organizedVideos.length} timestamp groups`)
      
      // Create video objects without URLs (let ContinuousPlayer handle URL creation)
      const videoGroups = organizedVideos.map(group => ({
        timestamp: group.timestamp,
        videos: Object.entries(group.videos).reduce((acc, [cameraType, file]) => {
          acc[cameraType] = {
            file,
            timestamp: group.timestamp
          }
          return acc
        }, {})
      }))

      setProcessingStatus('Ready to play!')
      onVideosOrganized(videoGroups)
      
    } catch (error) {
      setProcessingStatus('Error processing folder')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleClick = () => {
    folderInputRef.current?.click()
  }

  return (
    <div className="folder-input">
      <div
        onClick={handleClick}
        style={{
          border: '2px dashed rgba(255, 255, 255, 0.3)',
          borderRadius: '8px',
          padding: '40px',
          textAlign: 'center',
          cursor: 'pointer',
          transition: 'all 0.3s ease',
          background: 'rgba(255, 255, 255, 0.05)',
          opacity: isProcessing ? 0.7 : 1,
          pointerEvents: isProcessing ? 'none' : 'auto'
        }}
        onMouseEnter={(e) => {
          if (!isProcessing) {
            e.target.style.borderColor = '#00d4ff'
            e.target.style.background = 'rgba(0, 212, 255, 0.1)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isProcessing) {
            e.target.style.borderColor = 'rgba(255, 255, 255, 0.3)'
            e.target.style.background = 'rgba(255, 255, 255, 0.05)'
          }
        }}
      >
        <div style={{ fontSize: '3rem', marginBottom: '20px' }}>📁</div>
        <h3 style={{ marginBottom: '10px', color: '#00d4ff' }}>
          {isProcessing ? 'Processing...' : 'Select Folder with Tesla Videos'}
        </h3>
        <p style={{ color: '#888', marginBottom: '20px' }}>
          {isProcessing ? processingStatus : 'Click to browse for a folder containing Tesla video files'}
        </p>
        <p style={{ fontSize: '0.9rem', color: '#666' }}>
          Will scan all subfolders for files matching: YYYY-MM-DD_HH-MM-SS-{'{camera_type}'}.mp4
        </p>
        <p style={{ fontSize: '0.9rem', color: '#666' }}>
          Cameras: front, back, left_repeater, right_repeater
        </p>
        {isProcessing && (
          <div style={{ marginTop: '20px' }}>
            <div className="loading-spinner"></div>
          </div>
        )}
      </div>
      
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        accept="video/mp4,.mp4"
        onChange={handleFolderSelect}
        style={{ display: 'none' }}
      />
    </div>
  )
}

export default FolderInput 