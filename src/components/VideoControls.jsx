import React, { useState } from 'react'

function VideoControls({
  isPlaying,
  currentTime,
  duration,
  onPlayPause,
  onSeek,
  selectedCameras,
  cameras,
  onToggleCamera
}) {
  const [seekTime, setSeekTime] = useState('')

  const formatTime = (time) => {
    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  }

  const handleSeekInput = (e) => {
    setSeekTime(e.target.value)
  }

  const handleSeekSubmit = (e) => {
    e.preventDefault()
    const time = parseFloat(seekTime)
    if (!isNaN(time) && time >= 0 && time <= duration) {
      onSeek(time)
      setSeekTime('')
    }
  }

  const handleProgressClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const percentage = clickX / rect.width
    const newTime = percentage * duration
    onSeek(newTime)
  }

  const progressPercentage = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div>
      <div className="controls-grid">
        <div className="control-group">
          <label>Camera Selection</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {Object.entries(cameras).map(([cameraType, camera]) => (
              <button
                key={cameraType}
                className={`camera-toggle ${selectedCameras.includes(cameraType) ? 'active' : ''}`}
                onClick={() => onToggleCamera(cameraType)}
                style={{ 
                  borderColor: camera.color,
                  color: selectedCameras.includes(cameraType) ? '#000' : '#fff',
                  background: selectedCameras.includes(cameraType) ? camera.color : 'rgba(255, 255, 255, 0.1)'
                }}
              >
                {camera.name}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <label>Jump to Time (seconds)</label>
          <form onSubmit={handleSeekSubmit} style={{ display: 'flex', gap: '8px' }}>
            <input
              type="number"
              step="0.1"
              min="0"
              max={duration}
              value={seekTime}
              onChange={handleSeekInput}
              placeholder="0.0"
              style={{ flex: 1 }}
            />
            <button type="submit" className="control-button" style={{ padding: '10px 15px' }}>
              Go
            </button>
          </form>
        </div>

        <div className="control-group">
          <label>Current Time</label>
          <div className="timestamp-display">
            {formatTime(currentTime)} / {formatTime(duration)}
          </div>
        </div>
      </div>

      <div className="progress-bar" onClick={handleProgressClick}>
        <div 
          className="progress-fill" 
          style={{ width: `${progressPercentage}%` }}
        />
      </div>

      <div className="playback-controls">
        <button
          className="control-button"
          onClick={onPlayPause}
        >
          {isPlaying ? '⏸️ Pause' : '▶️ Play'}
        </button>
        


        <button
          className="control-button"
          onClick={() => onSeek(currentTime - 10)}
          disabled={currentTime <= 0}
        >
          ⏪ -10s
        </button>

        <button
          className="control-button"
          onClick={() => onSeek(currentTime + 10)}
          disabled={currentTime >= duration}
        >
          +10s ⏩
        </button>

        <button
          className="control-button"
          onClick={() => onSeek(0)}
          disabled={currentTime <= 0}
        >
          ⏮️ Start
        </button>

        <button
          className="control-button"
          onClick={() => onSeek(duration)}
          disabled={currentTime >= duration}
        >
          End ⏭️
        </button>
      </div>
    </div>
  )
}

export default VideoControls 