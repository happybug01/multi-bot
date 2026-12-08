package com.vicmac.multibot

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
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
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * MultiBot — écran unique, simple et lisible.
 *  - Une seule vue plein écran à la fois (guide OU tableau de bord) : jamais d'écran partagé.
 *  - 3 cartes : ① Termux (liens F-Droid + GitHub), ② Installer & démarrer, ③ Configurer (+ URL Internet).
 *  - Détection Termux robuste (liste des packages installés), revérifiée à chaque onResume.
 *  - Bouton 🔄 MàJ : compare la version installée avec la dernière release GitHub (API publique).
 */
class MainActivity : AppCompatActivity() {

    private lateinit var scroll: ScrollView
    private lateinit var web: WebView
    private lateinit var statusChip: TextView
    private lateinit var step1Status: TextView
    private lateinit var step2Status: TextView
    private lateinit var logView: TextView
    private lateinit var updateText: TextView
    private lateinit var versionText: TextView
    private lateinit var btnInstall: Button
    private lateinit var btnOpenDash: Button
    private lateinit var urlInput: EditText
    private lateinit var progress: ProgressBar
    private val handler = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("multibot", Context.MODE_PRIVATE) }

    private val dashboardLocal = "http://127.0.0.1:8787"
    private val urlFdroid = "https://f-droid.org/packages/com.termux/"
    private val urlGithub = "https://github.com/termux/termux-app/releases"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        // Service de maintien éveillé (CPU + WiFi) 24/7
        ContextCompat.startForegroundService(this, Intent(this, BotService::class.java))

        setContentView(buildUi())
        refreshAll()
        checkForUpdates() // vérifie une mise à jour à chaque ouverture
    }

    // ---------------- UI ----------------

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun roundedBg(color: Int, radiusDp: Int = 12): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radiusDp).toFloat()
        }

    private fun buildUi(): View {
        val bg = Color.parseColor("#0F1420")
        val card = Color.parseColor("#171E2E")
        val accent = Color.parseColor("#4F8CFF")
        val textCol = Color.parseColor("#E6EBF5")
        val muted = Color.parseColor("#8B96AD")

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
        }

        // --- barre du haut ---
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(14), dp(16), dp(10))
        }
        topBar.addView(TextView(this).apply {
            this.text = "🤖 MultiBot"
            textSize = 20f
            setTypeface(null, android.graphics.Typeface.BOLD)
            setTextColor(textCol)
        })
        versionText = TextView(this).apply {
            text = "v" + currentVersion()
            textSize = 12f
            setTextColor(muted)
            setPadding(dp(8), dp(4), dp(8), dp(4))
        }
        topBar.addView(versionText)
        statusChip = TextView(this).apply {
            this.text = "…"
            textSize = 12f
            setTextColor(Color.WHITE)
            setPadding(dp(10), dp(4), dp(10), dp(4))
            background = roundedBg(Color.parseColor("#2A3550"), 999)
            setPadding(dp(12), dp(6), dp(12), dp(6))
        }
        topBar.addView(statusChip, LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
            leftMargin = dp(10)
        })
        topBar.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        updateText = TextView(this).apply {
            this.text = "🔄 MàJ"
            textSize = 13f
            setTextColor(accent)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            isClickable = true
            setOnClickListener { checkForUpdates() }
        }
        topBar.addView(updateText)
        root.addView(topBar)

        // --- contenu plein écran : UNE SEULE vue visible à la fois ---
        val content = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f)
        }

        // vue guide (landing)
        scroll = ScrollView(this)
        val landing = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(4), dp(16), dp(24))
        }
        scroll.addView(landing)

        landing.addView(TextView(this).apply {
            this.text = "Aucune ligne de commande à taper. 3 étapes :"
            textSize = 14f
            setTextColor(muted)
            setPadding(0, 0, 0, dp(12))
        })

        // --- carte 1 : Termux ---
        landing.addView(card(cardBg = card) { c ->
            c.addView(title("① Installe Termux (obligatoire)", accent, textCol))
            c.addView(body(
                "Le bot a besoin de Node.js : Termux fournit cet environnement sur Android, sans root. " +
                    "⚠️ La version Play Store est cassée : télécharge-la ici (au choix) :", muted, textCol
            ))
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            row.addView(Button(this).apply {
                this.text = "📥 F-Droid"
                setOnClickListener { openUrl(urlFdroid) }
            }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
            row.addView(Button(this).apply {
                this.text = "📥 GitHub (APK officiel)"
                setOnClickListener { openUrl(urlGithub) }
            }, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply { leftMargin = dp(8) })
            c.addView(row)
            val row1 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            step1Status = TextView(this).apply { textSize = 13f; setPadding(0, dp(8), 0, 0) }
            row1.addView(step1Status, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
            row1.addView(Button(this).apply {
                text = "🔄 Revérifier"
                textSize = 12f
                setOnClickListener { refreshAll(); Toast.makeText(this@MainActivity, "Termux détecté : ${isTermuxInstalled()}", Toast.LENGTH_SHORT).show() }
            })
            c.addView(row1)
            c.addView(android.widget.CheckBox(this).apply {
                text = "Termux est installé mais non détecté → forcer l'étape ②"
                textSize = 12f
                setTextColor(muted)
                isChecked = prefs.getBoolean("force_termux", false)
                setOnCheckedChangeListener { _, b ->
                    prefs.edit().putBoolean("force_termux", b).apply()
                    refreshAll()
                }
            })
        })

        // --- carte 2 : installer & démarrer ---
        landing.addView(card(cardBg = card) { c ->
            c.addView(title("② Installe et démarre le bot", accent, textCol))
            c.addView(body("Un appui : l'appli copie le bot dans Termux, installe Node et les dépendances, puis lance le bot en arrière-plan. Rien à taper.", muted, textCol))
            btnInstall = Button(this).apply {
                this.text = "⚙️ Installer & démarrer automatiquement"
                textSize = 15f
                setTextColor(Color.WHITE)
                background = roundedBg(accent, 10)
                setOnClickListener { installAndStart() }
            }
            c.addView(btnInstall, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
            progress = ProgressBar(this).apply { visibility = View.GONE; setPadding(0, dp(8), 0, 0) }
            c.addView(progress)
            step2Status = TextView(this).apply { textSize = 13f; setPadding(0, dp(6), 0, 0) }
            c.addView(step2Status)
            logView = TextView(this).apply {
                textSize = 11f
                setTextColor(muted)
                setPadding(0, dp(6), 0, 0)
                text = ""
            }
            c.addView(logView)
        })

        // --- carte 3 : configurer ---
        landing.addView(card(cardBg = card) { c ->
            c.addView(title("③ Configure dans le tableau de bord", accent, textCol))
            c.addView(body(
                "Clé API de l'IA (gratuite : Groq console.groq.com ou Gemini aistudio.google.com), " +
                    "plateformes à cocher, QR WhatsApp à scanner une fois, puis Enregistrer.", muted, textCol
            ))
            c.addView(body("🌐 Accès par Internet (optionnel) : colle ici l'URL du tunnel ./tunnel.sh + ?token=… (vide = local)", muted, textCol))
            urlInput = EditText(this).apply {
                hint = "https://xxxx.trycloudflare.com/?token=…  (vide = 127.0.0.1:8787)"
                setText(prefs.getString("dash_url", ""))
                setTextColor(textCol)
                setHintTextColor(muted)
                background = roundedBg(Color.parseColor("#1D2638"), 8)
                setPadding(dp(10), dp(8), dp(10), dp(8))
                addTextChangedListener(object : android.text.TextWatcher {
                    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                        prefs.edit().putString("dash_url", s?.toString()?.trim() ?: "").apply()
                    }
                    override fun afterTextChanged(s: android.text.Editable?) {}
                })
            }
            c.addView(urlInput, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) })
            btnOpenDash = Button(this).apply {
                this.text = "📊 Ouvrir le tableau de bord"
                setTextColor(Color.WHITE)
                background = roundedBg(accent, 10)
                isEnabled = false
                alpha = 0.4f
                setOnClickListener {
                    showDashboard()
                }
            }
            c.addView(btnOpenDash, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { topMargin = dp(10) })
        })

        content.addView(scroll, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))

        // vue tableau de bord (cachée tant que le guide est affiché)
        web = WebView(this).apply {
            visibility = View.GONE
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            setBackgroundColor(bg)
            webViewClient = object : WebViewClient() {
                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    if (url.startsWith("http://127.0.0.1") || url.startsWith("https://")) {
                        if (url.contains("trycloudflare") || url.contains("127.0.0.1")) return false
                        openUrl(url)
                        return true
                    }
                    return false
                }
            }
        }
        content.addView(web, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        root.addView(content)
        return root
    }

    private fun card(cardBg: Int, build: (LinearLayout) -> Unit): LinearLayout {
        val c = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = roundedBg(cardBg, 14)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(14)
            }
        }
        build(c)
        return c
    }

    private fun title(t: String, accent: Int, text: Int) = TextView(this).apply {
        this.text = t
        textSize = 16f
        setTypeface(null, android.graphics.Typeface.BOLD)
        setTextColor(accent)
        setPadding(0, 0, 0, dp(6))
    }

    private fun body(t: String, muted: Int, text: Int) = TextView(this).apply {
        this.text = t
        textSize = 13f
        setTextColor(muted)
        setPadding(0, 0, 0, dp(8))
    }

    private fun showDashboard() {
        scroll.visibility = View.GONE
        web.visibility = View.VISIBLE
        web.loadUrl(dashboardBase())
    }

    // ---------------- états ----------------

    private fun dashboardBase(): String {
        val u = prefs.getString("dash_url", "")?.trim().orEmpty()
        return if (u.isNotEmpty()) u.removeSuffix("/") else dashboardLocal
    }

    private fun isTermuxInstalled(): Boolean {
        if (prefs.getBoolean("force_termux", false)) return true
        return try {
            packageManager.getInstalledPackages(0).any { it.packageName == "com.termux" }
        } catch (e: Exception) {
            false
        }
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

    private fun refreshAll() {
        val termux = isTermuxInstalled()
        step1Status.text = if (termux) "✅ Termux détecté" else "❌ Termux non détecté — étape ① (F-Droid ou GitHub)"
        step1Status.setTextColor(Color.parseColor(if (termux) "#2ECC71" else "#E74C3C"))
        btnInstall.isEnabled = termux
        btnInstall.alpha = if (termux) 1f else 0.4f

        Thread {
            val up = dashboardUp()
            handler.post {
                step2Status.text = if (up) "✅ Bot en cours — tableau de bord dispo" else "⏳ Bot pas encore lancé — étape ②"
                step2Status.setTextColor(Color.parseColor(if (up) "#2ECC71" else "#8B96AD"))
                btnOpenDash.isEnabled = up
                btnOpenDash.alpha = if (up) 1f else 0.4f
                statusChip.text = if (up) "● bot en ligne" else "○ bot arrêté"
                statusChip.background = roundedBg(Color.parseColor(if (up) "#1E5B3A" else "#2A3550"), 999)
                if (up && web.visibility != View.VISIBLE && scroll.visibility == View.VISIBLE && !landingShownByUser) {
                    // ne bascule pas automatiquement si l'utilisateur lit le guide
                }
            }
        }.start()
    }

    private var landingShownByUser = false

    // ---------------- mises à jour (GitHub Releases, API publique) ----------------

    private fun currentVersion(): String {
        return try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
        } catch (e: Exception) {
            "?"
        }
    }

    private fun checkForUpdates() {
        val current = currentVersion()
        updateText.text = "🔄 v$current : vérification…"
        Thread {
            try {
                val conn = URL("https://api.github.com/repos/happybug01/multi-bot/releases/latest").openConnection() as HttpURLConnection
                conn.setRequestProperty("Accept", "application/vnd.github+json")
                conn.connectTimeout = 8000
                conn.readTimeout = 8000
                val json = JSONObject(conn.inputStream.readBytes().toString(Charsets.UTF_8))
                val tag = json.getString("tag_name").removePrefix("v")
                var apkUrl = "https://github.com/happybug01/multi-bot/releases/tag/v$tag"
                val assets = json.getJSONArray("assets")
                for (i in 0 until assets.length()) {
                    val a = assets.getJSONObject(i)
                    if (a.getString("name").endsWith(".apk")) apkUrl = a.getString("browser_download_url")
                }
                handler.post {
                    if (compareVersions(tag, current) > 0) {
                        updateText.text = "⬇️ v$current → v$tag : Installer"
                        updateText.setTextColor(Color.parseColor("#F1C40F"))
                        updateText.setOnClickListener { downloadAndInstall(apkUrl, tag) }
                        Toast.makeText(this, "Mise à jour dispo : tu es en v$current, la nouvelle est v$tag — appuie sur le bouton pour télécharger et installer (l'ancienne sera remplacée)", Toast.LENGTH_LONG).show()
                    } else {
                        updateText.text = "✅ à jour — v$current"
                        updateText.setTextColor(Color.parseColor("#2ECC71"))
                        Toast.makeText(this, "✅ Tu as déjà la dernière version (v$current)", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (e: Exception) {
                handler.post {
                    updateText.text = "🔄 MàJ"
                    Toast.makeText(this, "Vérification MàJ impossible (hors ligne ?)", Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    // ---------------- mise à jour in-app : télécharge l'APK et lance l'installeur ----------------
    // Même signature (debug.keystore commité) → Android remplace l'ancienne version à l'installation.

    private fun downloadAndInstall(url: String, version: String) {
        val current = currentVersion()
        updateText.text = "⬇️ v$current → v$version : 0%"
        updateText.setOnClickListener(null)
        Thread {
            try {
                val dir = File(getExternalFilesDir(null), "updates")
                dir.mkdirs()
                val apk = File(dir, "MultiBot-v$version.apk")
                val conn = URL(url).openConnection() as HttpURLConnection
                conn.connectTimeout = 15000
                conn.readTimeout = 30000
                val total = conn.contentLengthLong
                conn.inputStream.use { input ->
                    apk.outputStream().use { output ->
                        val buf = ByteArray(65536)
                        var read = 0L
                        var n: Int
                        while (input.read(buf).also { n = it } != -1) {
                            output.write(buf, 0, n)
                            read += n
                            if (total > 0) {
                                val pct = (read * 100 / total).toInt()
                                handler.post { updateText.text = "⬇️ v$current → v$version : $pct%" }
                            }
                        }
                    }
                }
                // nettoie les anciens APK téléchargés
                dir.listFiles()?.filter { it.name.endsWith(".apk") && it.name != apk.name }?.forEach { it.delete() }
                handler.post {
                    updateText.text = "📦 Installer v$version (remplace v$current)"
                    updateText.setTextColor(Color.parseColor("#2ECC71"))
                    updateText.setOnClickListener(null)
                    installApk(apk, version)
                }
            } catch (e: Exception) {
                handler.post {
                    updateText.text = "🔄 MàJ"
                    Toast.makeText(this, "Téléchargement échoué (${e.message}) — ouverture du lien dans le navigateur", Toast.LENGTH_LONG).show()
                    openUrl(url)
                }
            }
        }.start()
    }

    private fun installApk(apk: File, version: String) {
        try {
            val uri = FileProvider.getUriForFile(this, "com.vicmac.multibot.fileprovider", apk)
            val i = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(i)
            Toast.makeText(this, "Installation de v$version lancée — l'ancienne version sera remplacée automatiquement", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Impossible d'ouvrir l'installeur : ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun compareVersions(a: String, b: String): Int {
        val pa = a.split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(pa.size, pb.size)) {
            val x = pa.getOrElse(i) { 0 }
            val y = pb.getOrElse(i) { 0 }
            if (x != y) return x - y
        }
        return 0
    }

    // ---------------- installation automatique via Termux ----------------

    private fun openUrl(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: Exception) {
            Toast.makeText(this, url, Toast.LENGTH_LONG).show()
        }
    }

    private fun runTermuxCommand(cmd: String) {
        val i = Intent("com.termux.RUN_COMMAND").apply {
            setPackage("com.termux")
            putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", cmd))
            putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
        }
        try {
            startService(i)
        } catch (e: Exception) {
            handler.post {
                Toast.makeText(this, "Termux détecté mais refuse les commandes externes : ouvre Termux → ⋮ → Settings → autorise 'Allow external apps'", Toast.LENGTH_LONG).show()
            }
        }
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

    private fun log(msg: String) {
        handler.post {
            val lines = (logView.text.toString().split("\n") + msg).takeLast(8)
            logView.text = lines.joinToString("\n")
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
                        btnInstall.isEnabled = true
                        openUrl(urlFdroid)
                        Toast.makeText(this, "Installe Termux (F-Droid ou GitHub), reviens ici et appuie sur 🔄 Revérifier", Toast.LENGTH_LONG).show()
                    }
                    return@Thread
                }
                log("✅ Termux détecté")
                log("→ permission stockage (valide la boîte de dialogue Android)…")
                runTermuxCommand("termux-setup-storage")
                Thread.sleep(3000)
                log("→ copie du bot embarqué dans Termux…")
                copyAssetsToSharedStorage()
                val shared = "/sdcard/Android/data/com.vicmac.multibot/files"
                log("→ installation Node + dépendances (plusieurs minutes sur téléphone ancien)…")
                runTermuxCommand("BOT_ASSETS=$shared/bot bash $shared/bootstrap.sh")
                var up = false
                for (i in 0..300) { // jusqu'à 10 min
                    Thread.sleep(2000)
                    if (i % 15 == 0) log("→ attente du bot… ${i * 2}s")
                    if (dashboardUp()) { up = true; break }
                }
                handler.post {
                    progress.visibility = View.GONE
                    refreshAll()
                    if (up) {
                        log("✅ bot en ligne !")
                        showDashboard()
                        Toast.makeText(this, "✅ Bot démarré — configure dans le tableau de bord (étape ③)", Toast.LENGTH_LONG).show()
                    } else {
                        log("⏳ bot pas encore en ligne après 10 min")
                        Toast.makeText(this, "Toujours en cours… vérifie dans Termux : cat ~/multi-bot/bot.log — puis appuie sur « Ouvrir le tableau de bord »", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (e: Exception) {
                handler.post {
                    progress.visibility = View.GONE
                    btnInstall.isEnabled = true
                    log("❌ ${e.message}")
                    Toast.makeText(this, "Erreur: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    override fun onResume() {
        super.onResume()
        refreshAll() // re-détecte Termux si l'utilisateur vient de l'installer
        if (web.visibility == View.VISIBLE) web.reload()
    }
}
