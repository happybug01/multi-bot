package com.vicmac.multibot

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup.LayoutParams
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Appli MultiBot — AUCUNE ligne de commande requise.
 *
 * Écran d'accueil = guide en 3 étapes clairement expliquées :
 *   ① Installe Termux (obligatoire) — liens F-Droid ET GitHub officiels,
 *      avec explication de pourquoi le Play Store ne convient pas.
 *   ② Un appui sur « Installer & démarrer » : l'appli pilote Termux en
 *      arrière-plan (RUN_COMMAND), copie le bot embarqué dans l'APK,
 *      installe Node + les dépendances et lance le bot.
 *   ③ Toute la configuration se fait ensuite dans le tableau de bord
 *      (dashboard local 127.0.0.1:8787) : clés API, plateformes, QR WhatsApp.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private lateinit var scroll: ScrollView
    private lateinit var landing: LinearLayout
    private lateinit var progress: ProgressBar
    private lateinit var step1Status: TextView
    private lateinit var step2Status: TextView
    private lateinit var btnInstall: Button
    private lateinit var btnOpenDash: Button
    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("multibot", Context.MODE_PRIVATE) }
    private lateinit var urlInput: android.widget.EditText

    private val dashboardLocal = "http://127.0.0.1:8787"

    /** URL du dashboard : URL publique (tunnel Internet) si renseignée, sinon local. */
    private fun dashboardBase(): String {
        val u = prefs.getString("dash_url", "")?.trim().orEmpty()
        return if (u.isNotEmpty()) u.removeSuffix("/") else dashboardLocal
    }
    private val urlFdroid = "https://f-droid.org/packages/com.termux/"
    private val urlGithub = "https://github.com/termux/termux-app/releases"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        // Service de maintien éveillé (CPU + WiFi) 24/7, relancé au boot
        ContextCompat.startForegroundService(this, Intent(this, BotService::class.java))

        buildUi()
        refreshSteps()
        checkDashboard()
    }

    // ---------- UI ----------

    private fun buildUi() {
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = object : WebViewClient() {
                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    if (url.startsWith("http://127.0.0.1")) return false // le dashboard reste dans l'appli
                    openUrl(url) // les liens d'aide externes s'ouvrent dans le navigateur
                    return true
                }
            }
        }

        landing = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        scroll = ScrollView(this).apply { addView(landing) }
        val pad = (20 * resources.displayMetrics.density).toInt()
        landing.setPadding(pad, pad, pad, pad)

        landing.addView(TextView(this).apply {
            text = "🤖 MultiBot"
            textSize = 26f
            setPadding(0, 0, 0, 8)
        })
        landing.addView(TextView(this).apply {
            text = "Ton assistant IA sur WhatsApp, Discord, Telegram, Matrix, IRC et Slack.\nAucune ligne de commande à taper — 3 étapes :"
            textSize = 14f
            setPadding(0, 0, 0, 16)
        })

        // ---- Étape 1 : Termux ----
        landing.addView(stepTitle("① Installe Termux (obligatoire)"))
        landing.addView(TextView(this).apply {
            text = "Le bot a besoin de Node.js : Termux est un petit environnement Linux pour Android (sans root) qui fournit Node.\n" +
                "⚠️ La version du Play Store est obsolète et ne fonctionne plus sur les Android récents.\n" +
                "Télécharge Termux ici (au choix) :"
            textSize = 13f
            setPadding(0, 4, 0, 8)
        })
        val linksRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        linksRow.addView(Button(this).apply {
            text = "📥 F-Droid"
            setOnClickListener { openUrl(urlFdroid) }
        }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        linksRow.addView(Button(this).apply {
            text = "📥 GitHub (APK officiel)"
            setOnClickListener { openUrl(urlGithub) }
        }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        landing.addView(linksRow)
        step1Status = TextView(this).apply { textSize = 13f; setPadding(0, 8, 0, 0) }
        landing.addView(step1Status)
        landing.addView(divider())

        // ---- Étape 2 : installer & démarrer ----
        landing.addView(stepTitle("② Installe et démarre le bot"))
        landing.addView(TextView(this).apply {
            text = "Un seul appui : l'appli copie le bot dans Termux, installe Node et les dépendances, puis lance le bot en arrière-plan. Rien à taper."
            textSize = 13f
            setPadding(0, 4, 0, 8)
        })
        btnInstall = Button(this).apply {
            text = "⚙️ Installer & démarrer automatiquement"
            textSize = 15f
            setOnClickListener { installAndStart() }
        }
        landing.addView(btnInstall)
        progress = ProgressBar(this).apply { visibility = View.GONE; setPadding(0, 8, 0, 0) }
        landing.addView(progress)
        step2Status = TextView(this).apply { textSize = 13f; setPadding(0, 4, 0, 0) }
        landing.addView(step2Status)
        landing.addView(divider())

        // ---- Étape 3 : configurer ----
        landing.addView(stepTitle("③ Configure dans le tableau de bord"))
        landing.addView(TextView(this).apply {
            text = "Une fois le tableau de bord ouvert :\n" +
                "• colle ta clé API de l'IA (gratuite, sans carte) dans la section 🧠 — Groq (console.groq.com) ou Gemini (aistudio.google.com), tu peux en mettre plusieurs ;\n" +
                "• coche les plateformes à activer dans 📱 et remplis leurs identifiants ;\n" +
                "• pour WhatsApp : aucun identifiant, scanne simplement le QR affiché (WhatsApp → ⋮ → Appareils liés), une seule fois ;\n" +
                "• clique sur 💾 Enregistrer : le bot redémarre tout seul avec ta config."
            textSize = 13f
            setPadding(0, 4, 0, 8)
        })
        landing.addView(TextView(this).apply {
            text = "🌐 Accès par Internet (optionnel) : si tu as lancé ./tunnel.sh sur l'appareil qui héberge le bot, colle ici l'URL publique du dashboard avec son token, ex. https://xxxx.trycloudflare.com/?token=yyyy"
            textSize = 12f
            setPadding(0, 12, 0, 4)
        })
        urlInput = android.widget.EditText(this).apply {
            hint = "https://xxxx.trycloudflare.com/?token=…  (vide = local 127.0.0.1:8787)"
            setText(prefs.getString("dash_url", ""))
            addTextChangedListener(object : android.text.TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                    prefs.edit().putString("dash_url", s?.toString()?.trim() ?: "").apply()
                }
                override fun afterTextChanged(s: android.text.Editable?) {}
            })
        }
        landing.addView(urlInput)
        btnOpenDash = Button(this).apply {
            text = "📊 Ouvrir le tableau de bord"
            isEnabled = false
            setOnClickListener {
                scroll.visibility = View.GONE
                web.loadUrl(dashboardBase())
            }
        }
        landing.addView(btnOpenDash)

        // barre du haut : rouvre le guide à tout moment
        val topBar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        topBar.addView(Button(this).apply {
            text = "❓ Guide (3 étapes)"
            setOnClickListener {
                scroll.visibility = View.VISIBLE
                refreshSteps()
            }
        })

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(topBar, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
            addView(scroll, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))
            addView(web, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))
        }
        setContentView(root)
    }

    private fun stepTitle(t: String) = TextView(this).apply {
        text = t
        textSize = 16f
        setTextColor(Color.parseColor("#4f8cff"))
        setPadding(0, 12, 0, 4)
    }

    private fun divider() = View(this).apply {
        setBackgroundColor(Color.parseColor("#2a3550"))
        layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 2)
        setPadding(0, 8, 0, 8)
    }

    // ---------- états ----------

    private fun refreshSteps() {
        val termux = isTermuxInstalled()
        step1Status.text = if (termux) "✅ Termux détecté" else "❌ Termux non détecté — installe-le à l'étape ① (F-Droid ou GitHub)"
        step1Status.setTextColor(Color.parseColor(if (termux) "#2ecc71" else "#e74c3c"))
        btnInstall.isEnabled = termux
        btnInstall.alpha = if (termux) 1f else 0.4f
    }

    private fun dashboardUp(): Boolean {
        return try {
            val c = URL(dashboardBase() + "/api/status").openConnection() as HttpURLConnection
            c.connectTimeout = 1500
            c.readTimeout = 1500
            c.responseCode == 200
        } catch (e: Exception) {
            false
        }
    }

    private fun checkDashboard() {
        Thread {
            val up = dashboardUp()
            handler.post {
                step2Status.text = if (up) "✅ Bot en cours — tableau de bord disponible" else "⏳ Bot pas encore lancé — étape ②"
                step2Status.setTextColor(Color.parseColor(if (up) "#2ecc71" else "#8b96ad"))
                btnOpenDash.isEnabled = up
                btnOpenDash.alpha = if (up) 1f else 0.4f
                if (up && web.url.isNullOrEmpty()) web.loadUrl(dashboardBase())
            }
        }.start()
    }

    // ---------- installation automatique via Termux ----------

    private fun isTermuxInstalled(): Boolean = try {
        packageManager.getPackageInfo("com.termux", 0)
        true
    } catch (e: Exception) {
        false
    }

    private fun openUrl(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: Exception) {
            Toast.makeText(this, url, Toast.LENGTH_LONG).show()
        }
    }

    /** Exécute une commande bash dans Termux sans ouvrir de terminal. */
    private fun runTermuxCommand(cmd: String) {
        val i = Intent("com.termux.RUN_COMMAND").apply {
            setPackage("com.termux")
            putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", cmd))
            putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
        }
        startService(i)
    }

    private fun copyAssetsToSharedStorage() {
        val dest = getExternalFilesDir(null) ?: return
        dest.mkdirs()
        copyAssetDir("bot", File(dest, "bot"))
        assets.open("bootstrap.sh").use { input ->
            File(dest, "bootstrap.sh").outputStream().use { input.copyTo(it) }
        }
    }

    private fun copyAssetDir(assetPath: String, destDir: File) {
        destDir.mkdirs()
        val entries = assets.list(assetPath) ?: return
        for (entry in entries) {
            val sub = "$assetPath/$entry"
            if (assets.list(sub)?.isNotEmpty() == true) {
                copyAssetDir(sub, File(destDir, entry))
            } else {
                assets.open(sub).use { input ->
                    File(destDir, entry).outputStream().use { input.copyTo(it) }
                }
            }
        }
    }

    private fun installAndStart() {
        progress.visibility = View.VISIBLE
        btnInstall.isEnabled = false
        Thread {
            try {
                if (!isTermuxInstalled()) {
                    handler.post {
                        progress.visibility = View.GONE
                        openUrl(urlFdroid)
                        Toast.makeText(this, "Installe Termux (F-Droid ou GitHub), reviens ici et réappuie sur le bouton", Toast.LENGTH_LONG).show()
                    }
                    return@Thread
                }
                // 1. accès au stockage partagé (une seule boîte de dialogue Android à valider)
                runTermuxCommand("termux-setup-storage")
                Thread.sleep(2000)
                // 2. copie du bot embarqué dans l'APK + script d'amorçage
                copyAssetsToSharedStorage()
                // 3. bootstrap : installe Node, npm install, démarre le bot en arrière-plan
                val shared = "/sdcard/Android/data/com.vicmac.multibot/files"
                runTermuxCommand("BOT_ASSETS=$shared/bot bash $shared/bootstrap.sh")
                // 4. attend que le dashboard réponde (max ~90 s)
                var up = false
                for (i in 0..45) {
                    Thread.sleep(2000)
                    if (dashboardUp()) { up = true; break }
                }
                handler.post {
                    progress.visibility = View.GONE
                    refreshSteps()
                    if (up) {
                        scroll.visibility = View.GONE
                        web.loadUrl(dashboardBase())
                        Toast.makeText(this, "✅ Bot démarré — configure tout dans le tableau de bord (étape ③)", Toast.LENGTH_LONG).show()
                    } else {
                        Toast.makeText(this, "Installation lancée… patiente quelques secondes puis réappuie sur « Ouvrir le tableau de bord »", Toast.LENGTH_LONG).show()
                    }
                    checkDashboard()
                }
            } catch (e: Exception) {
                handler.post {
                    progress.visibility = View.GONE
                    btnInstall.isEnabled = true
                    Toast.makeText(this, "Erreur: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    override fun onResume() {
        super.onResume()
        refreshSteps() // détecte Termux si l'utilisateur vient de l'installer
        checkDashboard()
    }
}
