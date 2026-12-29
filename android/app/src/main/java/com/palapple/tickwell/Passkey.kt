package com.palapple.tickwell

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException

/** Asks Android for a passkey assertion. Passkeys are created on the web, not here. */
object Passkey {
    suspend fun assert(activity: Activity, optionsJson: String): String {
        val request = GetCredentialRequest(listOf(GetPublicKeyCredentialOption(optionsJson)))
        try {
            val credential = CredentialManager.create(activity).getCredential(activity, request).credential
            return (credential as? PublicKeyCredential)?.authenticationResponseJson
                ?: throw ApiError.Refused("That was not a passkey.")
        } catch (error: NoCredentialException) {
            throw ApiError.Refused(
                "No Tickwell passkey on this phone. Open your Tickwell site in Chrome and use Settings, Sign-in, Link another device.",
            )
        } catch (error: GetCredentialException) {
            if (error is androidx.credentials.exceptions.GetCredentialCancellationException) throw error
            throw ApiError.Refused(error.errorMessage?.toString() ?: "Sign-in with a passkey failed.")
        }
    }
}
