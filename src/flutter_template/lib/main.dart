import 'dart:async';
import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const AtlasSkladApp());
}

class AtlasSkladApp extends StatelessWidget {
  const AtlasSkladApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'АтласСклад',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF1D4ED8),
        useMaterial3: true,
      ),
      darkTheme: ThemeData.dark(useMaterial3: true),
      home: const AtlasShellScreen(),
    );
  }
}

class AtlasShellScreen extends StatefulWidget {
  const AtlasShellScreen({super.key});

  @override
  State<AtlasShellScreen> createState() => _AtlasShellScreenState();
}

class _AtlasShellScreenState extends State<AtlasShellScreen> {
  // Адрес вашего опубликованного приложения АтласСклад (можно заменить на свой домен)
  static const String defaultAppUrl = 'https://ais-pre-7nwrotavoxgqu73lfyeq2f-684173019102.asia-southeast1.run.app';

  late final WebViewController _controller;
  bool _loading = true;
  bool _permissionsAsked = false;

  @override
  void initState() {
    super.initState();
    _initController();
    unawaited(_requestStartupPermissions());
  }

  Future<void> _requestStartupPermissions() async {
    if (_permissionsAsked) return;
    _permissionsAsked = true;
    await [
      Permission.camera,
      Permission.microphone,
      Permission.contacts,
      Permission.photos,
    ].request();
  }

  void _initController() {
    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) {
            if (mounted) setState(() => _loading = false);
          },
          onNavigationRequest: (request) async {
            final uri = Uri.tryParse(request.url);
            if (uri != null &&
                (uri.scheme == 'tg' ||
                    uri.scheme == 'whatsapp' ||
                    uri.host.contains('t.me') ||
                    uri.host.contains('wa.me') ||
                    uri.scheme == 'tel')) {
              await launchUrl(uri, mode: LaunchMode.externalApplication);
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      )
      ..loadRequest(Uri.parse(defaultAppUrl));

    if (controller.platform is AndroidWebViewController) {
      final androidController = controller.platform as AndroidWebViewController;
      androidController.setMediaPlaybackRequiresUserGesture(false);
      androidController.setOnPlatformPermissionRequest((request) {
        request.grant();
      });
    }

    _controller = controller;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Stack(
          children: [
            WebViewWidget(controller: _controller),
            if (_loading)
              const Center(
                child: CircularProgressIndicator(),
              ),
          ],
        ),
      ),
    );
  }
}
