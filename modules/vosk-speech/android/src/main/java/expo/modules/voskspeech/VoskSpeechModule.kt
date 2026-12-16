package expo.modules.voskspeech

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.RecognitionListener
import org.vosk.android.SpeechService
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.ZipInputStream

private const val MODEL_URL = "https://huggingface.co/Yehor/vosk-uk/resolve/28beefa872f32ff5366854952c0489ef7f45acfc/uk_v3_dynamic_nano.zip?download=true"
private const val MODEL_SHA256 = "547a9a8226d12a8244260b9fc48d0fdcb67435eb197444bd047549ab20406410"
private const val MODEL_FOLDER = "vosk-uk-v3-nano"
private const val SAMPLE_RATE = 16000.0f
private const val TAG = "VoskSpeech"

class VoskSpeechModule : Module(), RecognitionListener {
  private val executor = Executors.newSingleThreadExecutor()
  private val mainHandler = Handler(Looper.getMainLooper())
  @Volatile private var speechService: SpeechService? = null
  @Volatile private var audioRecord: AudioRecord? = null
  @Volatile private var audioRouteLogged = false
  @Volatile private var model: Model? = null
  @Volatile private var recognizer: Recognizer? = null
  @Volatile private var isDownloading = false

  private fun appFilesDir(): File {
    val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
    return File(context.filesDir, "speech-models")
  }

  private fun installedModelDir(): File = File(appFilesDir(), MODEL_FOLDER)

  private fun isInstalled(): Boolean {
    val dir = installedModelDir()
    return File(dir, "am").isDirectory && File(dir, "conf").isDirectory
  }

  private fun parseText(raw: String?): String {
    if (raw.isNullOrBlank()) return ""
    return try {
      JSONObject(raw).let { it.optString("text", it.optString("partial", "")) }
    } catch (_: Exception) {
      raw
    }
  }

  private fun extractZip(zipFile: File, destination: File) {
    if (destination.exists()) destination.deleteRecursively()
    if (!destination.mkdirs() && !destination.isDirectory) {
      throw IllegalStateException("Could not create model extraction directory")
    }

    ZipInputStream(BufferedInputStream(FileInputStream(zipFile))).use { zip ->
      var entry = zip.nextEntry
      while (entry != null) {
        val output = File(destination, entry.name)
        val canonicalRoot = destination.canonicalFile
        val canonicalOutput = output.canonicalFile
        if (canonicalOutput.path != canonicalRoot.path && !canonicalOutput.path.startsWith(canonicalRoot.path + File.separator)) {
          throw IllegalStateException("Unsafe path in model archive")
        }
        if (entry.isDirectory) {
          if (!output.mkdirs() && !output.isDirectory) throw IllegalStateException("Could not create model directory")
        } else {
          output.parentFile?.let { if (!it.exists() && !it.mkdirs()) throw IllegalStateException("Could not create model folder") }
          BufferedOutputStream(FileOutputStream(output)).use { sink -> zip.copyTo(sink) }
        }
        zip.closeEntry()
        entry = zip.nextEntry
      }
    }
  }

  private fun findModelDirectory(root: File): File? {
    val children = root.listFiles() ?: return null
    if (File(root, "am").isDirectory && File(root, "conf").isDirectory) return root
    for (child in children) {
      if (child.isDirectory) {
        val found = findModelDirectory(child)
        if (found != null) return found
      }
    }
    return null
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { (it.toInt() and 0xff).toString(16).padStart(2, '0') }
  }

  private fun downloadAndInstall(promise: Promise) {
    if (isDownloading) {
      promise.reject("VOSK_DOWNLOAD_BUSY", "The Ukrainian speech model is already downloading", null)
      return
    }
    isDownloading = true
    executor.execute {
      var connection: HttpURLConnection? = null
      val base = appFilesDir()
      val zipFile = File(base, "$MODEL_FOLDER.download")
      val staging = File(base, "$MODEL_FOLDER.staging")
      try {
        if (!base.exists() && !base.mkdirs()) throw IllegalStateException("Could not create app model storage")
        connection = (URL(MODEL_URL).openConnection() as HttpURLConnection).apply {
          connectTimeout = 20000
          readTimeout = 60000
          instanceFollowRedirects = true
          requestMethod = "GET"
          setRequestProperty("User-Agent", "InstructorPro-Android")
        }
        connection.connect()
        val status = connection.responseCode
        if (status !in 200..299) throw IllegalStateException("Model download failed with HTTP $status")
        val total = connection.contentLength.toLong()
        var downloaded = 0L
        connection.inputStream.use { input ->
          FileOutputStream(zipFile).use { output ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
              val count = input.read(buffer)
              if (count < 0) break
              output.write(buffer, 0, count)
              downloaded += count
              val currentDownloaded = downloaded
              val percent = if (total > 0) ((currentDownloaded * 100) / total).toInt() else 0
              mainHandler.post { sendEvent("onDownloadProgress", mapOf("downloadedBytes" to currentDownloaded, "totalBytes" to total, "progress" to percent)) }
            }
          }
        }
        val actualHash = sha256(zipFile)
        if (!actualHash.equals(MODEL_SHA256, ignoreCase = true)) {
          throw IllegalStateException("Downloaded model checksum does not match")
        }
        extractZip(zipFile, staging)
        val modelRoot = findModelDirectory(staging) ?: throw IllegalStateException("The downloaded archive does not contain a valid Vosk model")
        val installed = installedModelDir()
        if (installed.exists() && !installed.deleteRecursively()) throw IllegalStateException("Could not replace the previous model")
        if (!modelRoot.renameTo(installed)) {
          modelRoot.copyRecursively(installed, overwrite = true)
          staging.deleteRecursively()
        } else {
          staging.deleteRecursively()
        }
        if (!isInstalled()) throw IllegalStateException("The installed Vosk model is incomplete")
        val archiveSize = zipFile.length()
        zipFile.delete()
        mainHandler.post { promise.resolve(mapOf("installed" to true, "sizeBytes" to archiveSize)) }
      } catch (error: Exception) {
        zipFile.delete()
        staging.deleteRecursively()
        mainHandler.post { promise.reject("VOSK_MODEL_DOWNLOAD_FAILED", error.message ?: "Could not install the Ukrainian model", error) }
      } finally {
        connection?.disconnect()
        isDownloading = false
      }
    }
  }

  @Synchronized
  private fun stopService() {
    Log.i(TAG, "stopService requested; serviceActive=${speechService != null}, recognizerActive=${recognizer != null}")

    // Stop and join the audio-recognition thread before releasing its native
    // Recognizer. All teardown paths go through this synchronized method.
    val service = speechService
    speechService = null
    if (service != null) {
      try {
        Log.i(TAG, "Calling SpeechService.stop()")
        service.stop()
        Log.i(TAG, "SpeechService.stop() completed")
      } catch (_: Exception) {
      }
      try {
        Log.i(TAG, "Calling SpeechService.shutdown()")
        service.shutdown()
        Log.i(TAG, "SpeechService.shutdown() completed")
      } catch (_: Exception) {
      }
    }

    audioRecord = null // SpeechService.shutdown() releases the supplied AudioRecord.
    val activeRecognizer = recognizer
    recognizer = null
    try {
      activeRecognizer?.close()
    } catch (_: Exception) {
    }
  }

  private fun logAudioRouteOnce() {
    if (audioRouteLogged) return
    audioRouteLogged = true
    val recorder = audioRecord
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val routed = recorder?.routedDevice
      Log.i(TAG, "Audio route after capture start: routedDevice=${routed?.let { "id=${it.id},type=${it.type},source=${it.productName}" } ?: "unavailable"}")
    }
  }

  override fun onPartialResult(hypothesis: String?) {
    logAudioRouteOnce()
    Log.d(TAG, "RecognitionListener.onPartialResult received; payloadLength=${hypothesis?.length ?: 0}")
    // Partial hypotheses are not evidence of continued speech. In particular,
    // Vosk can keep emitting empty/unchanged partials after a completed phrase.
    // Do not cancel the end-of-speech timer here.
    val text = parseText(hypothesis)
    if (text.isNotBlank()) mainHandler.post { sendEvent("onPartialResult", mapOf("text" to text)) }
  }

  override fun onResult(hypothesis: String?) {
    logAudioRouteOnce()
    Log.d(TAG, "RecognitionListener.onResult received; payloadLength=${hypothesis?.length ?: 0}")
    val text = parseText(hypothesis)
    if (text.isNotBlank()) mainHandler.post { sendEvent("onResult", mapOf("text" to text)) }
  }

  override fun onFinalResult(hypothesis: String?) {
    logAudioRouteOnce()
    Log.i(TAG, "RecognitionListener.onFinalResult received; payloadLength=${hypothesis?.length ?: 0}")
    val text = parseText(hypothesis)
    if (text.isNotBlank()) mainHandler.post { sendEvent("onFinalResult", mapOf("text" to text)) }
    stopService()
  }

  override fun onError(exception: Exception?) {
    Log.e(TAG, "RecognitionListener.onError", exception)
    mainHandler.post { sendEvent("onRecognitionError", mapOf("message" to (exception?.message ?: "Vosk recognition failed"))) }
    stopService()
  }

  override fun onTimeout() {
    Log.w(TAG, "RecognitionListener.onTimeout")
    mainHandler.post { sendEvent("onRecognitionTimeout", emptyMap()) }
    stopService()
  }

  override fun definition() = ModuleDefinition {
    Name("VoskSpeech")
    Events("onDownloadProgress", "onRecognitionStarted", "onPartialResult", "onResult", "onFinalResult", "onRecognitionError", "onRecognitionTimeout")

    AsyncFunction("isModelInstalled") {
      isInstalled()
    }

    AsyncFunction("downloadModel") { promise: Promise ->
      downloadAndInstall(promise)
    }

    AsyncFunction("startRecognition") { audioSource: String?, promise: Promise ->
      try {
        if (!isInstalled()) {
          promise.reject("VOSK_MODEL_MISSING", "The Ukrainian offline model is not installed", null)
          return@AsyncFunction
        }
        stopService()
        model?.close()
        if (appContext.reactContext == null) throw IllegalStateException("Android context is unavailable")
        Log.i(TAG, "Loading Vosk model from ${installedModelDir().absolutePath}")
        val loadedModel = Model(installedModelDir().absolutePath)
        Log.i(TAG, "Vosk model loaded successfully")
        model = loadedModel
        val loadedRecognizer = Recognizer(loadedModel, SAMPLE_RATE)
        Log.i(TAG, "Recognizer created; sampleRate=$SAMPLE_RATE")
        recognizer = loadedRecognizer
        val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
        val hasMicPermission = context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val minBufferBytes = AudioRecord.getMinBufferSize(
          SAMPLE_RATE.toInt(),
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        )
        Log.i(TAG, "Audio diagnostics: RECORD_AUDIO granted=$hasMicPermission, minBufferBytes=$minBufferBytes, requestedSource=${audioSource ?: "mic"}, channels=MONO, encoding=PCM_16BIT, sampleRate=$SAMPLE_RATE")
        if (!hasMicPermission) throw SecurityException("RECORD_AUDIO permission is not granted")
        if (minBufferBytes <= 0) throw IllegalStateException("Unsupported AudioRecord format: minBufferBytes=$minBufferBytes")

        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          val inputs = audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS).joinToString { device ->
            "id=${device.id},type=${device.type},channels=${device.channelCounts.joinToString(\"/\")},rates=${device.sampleRates.joinToString(\"/\")}"
          }
          Log.i(TAG, "Available audio inputs: ${if (inputs.isBlank()) "none" else inputs}")
        }
        Log.i(TAG, "Audio effects capability: noiseSuppressor=${NoiseSuppressor.isAvailable()}, automaticGainControl=${AutomaticGainControl.isAvailable()}, echoCanceler=${AcousticEchoCanceler.isAvailable()}")

        // MIC is the diagnostic default; VOICE_RECOGNITION remains selectable for A/B testing.
        val source = if (audioSource?.lowercase() == "voice_recognition") {
          MediaRecorder.AudioSource.VOICE_RECOGNITION
        } else {
          MediaRecorder.AudioSource.MIC
        }
        val sourceLabel = if (source == MediaRecorder.AudioSource.MIC) "MIC" else "VOICE_RECOGNITION"
        val recorder = AudioRecord(
          source,
          SAMPLE_RATE.toInt(),
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT,
          maxOf(minBufferBytes, SAMPLE_RATE.toInt() * 2 / 5)
        )
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
          recorder.release()
          throw IllegalStateException("AudioRecord(MIC) could not be initialized")
        }
        audioRecord = recorder
        audioRouteLogged = false
        Log.i(TAG, "Created AudioRecord: source=$sourceLabel, state=${recorder.state}, sessionId=${recorder.audioSessionId}, bufferBytes=${maxOf(minBufferBytes, SAMPLE_RATE.toInt() * 2 / 5)}")
        val service = try {
          SpeechService(loadedRecognizer, SAMPLE_RATE, recorder)
        } catch (error: Exception) {
          audioRecord = null
          recorder.release()
          throw error
        }
        speechService = service
        Log.i(TAG, "Calling SpeechService.startListening()")
        service.startListening(this@VoskSpeechModule)
        Log.i(TAG, "SpeechService.startListening() returned without exception")
        mainHandler.post {
          Log.i(TAG, "Emitting onRecognitionStarted")
          sendEvent("onRecognitionStarted", emptyMap())
        }
        promise.resolve(null)
      } catch (error: Exception) {
        Log.e(TAG, "startRecognition failed", error)
        stopService()
        model?.close()
        model = null
        promise.reject("VOSK_START_FAILED", error.message ?: "Could not start offline speech recognition", error)
      }
    }

    Function("stopRecognition") {
      stopService()
    }

    AsyncFunction("unloadModel") {
      stopService()
      model?.close()
      model = null
      true
    }

    OnDestroy {
      stopService()
      model?.close()
      model = null
      executor.shutdownNow()
    }
  }
}
