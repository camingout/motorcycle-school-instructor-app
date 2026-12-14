package expo.modules.googlecalendarauth

import android.app.Activity
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val AUTHORIZATION_REQUEST_CODE = 7351
private const val CALENDAR_EVENTS_SCOPE = "https://www.googleapis.com/auth/calendar.events"
private const val CALENDAR_LIST_SCOPE = "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
private const val OPENID_SCOPE = "openid"
private const val EMAIL_SCOPE = "email"
private const val PROFILE_SCOPE = "profile"

class GoogleCalendarAuthModule : Module() {
  private var pendingAuthorizationPromise: Promise? = null
  private var authorizationInProgress = false

  private fun requestedScopes() = listOf(
    Scope(CALENDAR_EVENTS_SCOPE),
    Scope(CALENDAR_LIST_SCOPE),
    Scope(OPENID_SCOPE),
    Scope(EMAIL_SCOPE),
    Scope(PROFILE_SCOPE)
  )

  private fun requestedIdentityScopes() = listOf(
    Scope(OPENID_SCOPE),
    Scope(EMAIL_SCOPE),
    Scope(PROFILE_SCOPE)
  )

  private fun resolveAuthorizationResult(result: AuthorizationResult, promise: Promise) {
    authorizationInProgress = false
    val token = result.accessToken
    if (token.isNullOrBlank()) {
      promise.reject("GOOGLE_AUTH_NO_TOKEN", "Google did not return an access token", null)
    } else {
      promise.resolve(token)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("GoogleCalendarAuth")

    AsyncFunction("clearAuthorizationToken") { token: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("GOOGLE_AUTH_NO_ACTIVITY", "No active Android activity is available", null)
        return@AsyncFunction
      }
      if (token.isBlank()) {
        promise.reject("GOOGLE_AUTH_NO_TOKEN", "Google access token is empty", null)
        return@AsyncFunction
      }

      val request = ClearTokenRequest.builder().setToken(token).build()
      Identity.getAuthorizationClient(activity)
        .clearToken(request)
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { error ->
          promise.reject("GOOGLE_AUTH_CLEAR_TOKEN_FAILED", error.message, error)
        }
    }

    AsyncFunction("authorizeIdentity") { promise: Promise ->
      if (authorizationInProgress) {
        promise.reject("GOOGLE_AUTH_IN_PROGRESS", "Google authorization is already in progress", null)
        return@AsyncFunction
      }

      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("GOOGLE_AUTH_NO_ACTIVITY", "No active Android activity is available", null)
        return@AsyncFunction
      }

      authorizationInProgress = true
      val request = AuthorizationRequest.builder()
        .setRequestedScopes(requestedIdentityScopes())
        .build()

      Identity.getAuthorizationClient(activity)
        .authorize(request)
        .addOnSuccessListener { result ->
          if (result.hasResolution()) {
            val pendingIntent = result.pendingIntent
            if (pendingIntent == null) {
              authorizationInProgress = false
              promise.reject("GOOGLE_AUTH_NO_RESOLUTION", "Google authorization requires a resolution but did not provide one", null)
              return@addOnSuccessListener
            }

            pendingAuthorizationPromise = promise
            try {
              activity.startIntentSenderForResult(
                pendingIntent.intentSender,
                AUTHORIZATION_REQUEST_CODE,
                null,
                0,
                0,
                0
              )
            } catch (error: Exception) {
              pendingAuthorizationPromise = null
              authorizationInProgress = false
              promise.reject("GOOGLE_AUTH_LAUNCH_FAILED", error.message, error)
            }
          } else {
            resolveAuthorizationResult(result, promise)
          }
        }
        .addOnFailureListener { error ->
          authorizationInProgress = false
          promise.reject("GOOGLE_AUTH_FAILED", error.message, error)
        }
    }

    AsyncFunction("authorize") { promise: Promise ->
      if (authorizationInProgress) {
        promise.reject("GOOGLE_AUTH_IN_PROGRESS", "Google authorization is already in progress", null)
        return@AsyncFunction
      }

      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("GOOGLE_AUTH_NO_ACTIVITY", "No active Android activity is available", null)
        return@AsyncFunction
      }

      authorizationInProgress = true
      val request = AuthorizationRequest.builder()
        .setRequestedScopes(requestedScopes())
        .build()

      Identity.getAuthorizationClient(activity)
        .authorize(request)
        .addOnSuccessListener { result ->
          if (result.hasResolution()) {
            val pendingIntent = result.pendingIntent
            if (pendingIntent == null) {
              authorizationInProgress = false
              promise.reject("GOOGLE_AUTH_NO_RESOLUTION", "Google authorization requires a resolution but did not provide one", null)
              return@addOnSuccessListener
            }

            pendingAuthorizationPromise = promise
            try {
              activity.startIntentSenderForResult(
                pendingIntent.intentSender,
                AUTHORIZATION_REQUEST_CODE,
                null,
                0,
                0,
                0
              )
            } catch (error: Exception) {
              pendingAuthorizationPromise = null
              authorizationInProgress = false
              promise.reject("GOOGLE_AUTH_LAUNCH_FAILED", error.message, error)
            }
          } else {
            resolveAuthorizationResult(result, promise)
          }
        }
        .addOnFailureListener { error ->
          authorizationInProgress = false
          promise.reject("GOOGLE_AUTH_FAILED", error.message, error)
        }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != AUTHORIZATION_REQUEST_CODE) {
        return@OnActivityResult
      }

      val promise = pendingAuthorizationPromise
      pendingAuthorizationPromise = null
      authorizationInProgress = false
      if (promise == null) {
        return@OnActivityResult
      }

      if (payload.resultCode != Activity.RESULT_OK || payload.data == null) {
        promise.reject("GOOGLE_AUTH_CANCELLED", "Google authorization was cancelled", null)
        return@OnActivityResult
      }

      try {
        val activity = appContext.currentActivity
        if (activity == null) {
          promise.reject("GOOGLE_AUTH_NO_ACTIVITY", "No active Android activity is available", null)
          return@OnActivityResult
        }
        val result = Identity.getAuthorizationClient(activity)
          .getAuthorizationResultFromIntent(payload.data)
        resolveAuthorizationResult(result, promise)
      } catch (error: Exception) {
        promise.reject("GOOGLE_AUTH_RESULT_FAILED", error.message, error)
      }
    }
  }
}
