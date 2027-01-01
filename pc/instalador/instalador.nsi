; Instalador do ChoccoFun. Montado por ferramentas/instalador.cjs, que passa VERSAO, PACOTE, SAIDA, TAMANHO e LISTA.
Unicode true
ManifestDPIAware true
ManifestSupportedOS all
RequestExecutionLevel user
SetCompressor /FINAL lzma
CRCCheck on
XPStyle on
!include nsDialogs.nsh
!include LogicLib.nsh
!include WinMessages.nsh
!include FileFunc.nsh
!include x64.nsh
!include WinVer.nsh

!define NOME "ChoccoFun"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChoccoFun"
!define PLACA "Software\Microsoft\DirectX\UserGpuPreferences"
!define FUNDO 1A080A
!define OURO C6924E
!define CREME F6E8CB
!define AREIA D9CFC0
!define VINHO 6B1C22
!define VIVO 8F2A32
!define ESCURO 2A0E11

Name "${NOME}"
Caption "${NOME}"
UninstallCaption "${NOME}"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
InstallDirRegKey HKCU "${CHAVE}" "InstallLocation"
Icon "..\app\icone.ico"
UninstallIcon "..\app\icone.ico"
BrandingText " "
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true
LoadLanguageFile "${NSISDIR}\Contrib\Language files\PortugueseBR.nlf"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "${NOME}"
VIAddVersionKey /LANG=1046 "CompanyName" "Team Ross"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do ${NOME}"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Team Ross. Todos os direitos reservados."

Var Dpi
Var Arte
Var HArte
Var Pag
Var F1
Var F2
Var F3
Var F4
Var NB
Var B1L
Var B1F
Var B1S
Var B2L
Var B2F
Var B2S
Var B3L
Var B3F
Var B3S
Var Aceito
Var AMesa
Var AMenu
Var Abre
Var Apaga
Var C1F
Var C2F
Var Pasta
Var Aviso
Var Barra
Var Frase
Var Fase
Var Tmp

; ---------- medidas: tudo em pontos de 96 dpi, multiplicado pela escala da tela
!macro PX saida v
  IntOp ${saida} ${v} * $Dpi
  IntOp ${saida} ${saida} / 96
!macroend
!define PX "!insertmacro PX"

; coloca um controle na pagina: TIPO x y l a texto
!macro POE tipo x y l a texto
  ${PX} $R1 ${x}
  ${PX} $R2 ${y}
  ${PX} $R3 ${l}
  ${PX} $R4 ${a}
  ${NSD_Create${tipo}} $R1 $R2 $R3 $R4 "${texto}"
  Pop $R0
!macroend
!define POE "!insertmacro POE"
; manda para o fundo da pilha: o que foi criado antes fica por cima
!macro FUNDAO h
  System::Call 'user32::SetWindowPos(p ${h}, p 1, i 0, i 0, i 0, i 0, i 0x13)'
!macroend
!define FUNDAO "!insertmacro FUNDAO"
; moldura de um ponto feita com quatro linhas, sem nada por cima de nada (medidas ja em pontos da tela)
!macro QUADRO x y l a
  ${NSD_CreateLabel} ${x} ${y} ${l} 1 ""
  Pop $R0
  SetCtlColors $R0 "" ${OURO}
  IntOp $R0 ${y} + ${a}
  IntOp $R0 $R0 - 1
  ${NSD_CreateLabel} ${x} $R0 ${l} 1 ""
  Pop $R0
  SetCtlColors $R0 "" ${OURO}
  IntOp $R5 ${y} + 1
  IntOp $R6 ${a} - 2
  ${NSD_CreateLabel} ${x} $R5 1 $R6 ""
  Pop $R0
  SetCtlColors $R0 "" ${OURO}
  IntOp $R0 ${x} + ${l}
  IntOp $R0 $R0 - 1
  ${NSD_CreateLabel} $R0 $R5 1 $R6 ""
  Pop $R0
  SetCtlColors $R0 "" ${OURO}
!macroend
!define QUADRO "!insertmacro QUADRO"
!macro COR h frente fundo fonte
  SetCtlColors ${h} ${frente} ${fundo}
  SendMessage ${h} ${WM_SETFONT} ${fonte} 1
!macroend
!define COR "!insertmacro COR"
!macro FALA x y l a texto frente fonte
  ${POE} Label ${x} ${y} ${l} ${a} "${texto}"
  ${COR} $R0 ${frente} ${FUNDO} ${fonte}
!macroend
!define FALA "!insertmacro FALA"

; botao: texto que aceita Tab e Enter, com o fundo e a borda por baixo. N de 1 a 3; forte 1 ou 0
!macro BOTAO n x y l a texto forte acao
  StrCpy $B${n}S ${forte}
  ; mede o texto para ficar no centro
  System::Call 'user32::GetDC(p $HWNDPARENT) p .r1'
  System::Call 'gdi32::SelectObject(p r1, p $F2) p .r2'
  StrLen $R5 "${texto}"
  System::Call '*(i, i) p .r3'
  System::Call 'gdi32::GetTextExtentPoint32W(p r1, w "${texto}", i $R5, p r3)'
  System::Call '*$3(i .R6, i .R7)'
  System::Free $3
  System::Call 'gdi32::SelectObject(p r1, p r2)'
  System::Call 'user32::ReleaseDC(p $HWNDPARENT, p r1)'
  ${PX} $R1 ${x}
  ${PX} $R2 ${y}
  ${PX} $R3 ${l}
  ${PX} $R4 ${a}
  IntOp $R6 $R6 + 4
  IntOp $R8 $R3 - $R6
  IntOp $R8 $R8 / 2
  IntOp $R8 $R8 + $R1
  IntOp $R9 $R4 - $R7
  IntOp $R9 $R9 / 2
  IntOp $R9 $R9 + $R2
  ${NSD_CreateLink} $R8 $R9 $R6 $R7 "${texto}"
  Pop $B${n}L
  SendMessage $B${n}L ${WM_SETFONT} $F2 1
  ${NSD_OnClick} $B${n}L ${acao}
  IntOp $R5 $R1 + 1
  IntOp $R6 $R2 + 1
  IntOp $R7 $R3 - 2
  IntOp $R8 $R4 - 2
  ${NSD_CreateLabel} $R5 $R6 $R7 $R8 ""
  Pop $B${n}F
  ${FUNDAO} $B${n}F
  ${NSD_OnClick} $B${n}F ${acao}
  ${If} ${forte} = 1
    SetCtlColors $B${n}L ${CREME} ${VINHO}
    SetCtlColors $B${n}F ${CREME} ${VINHO}
  ${Else}
    SetCtlColors $B${n}L ${AREIA} ${ESCURO}
    SetCtlColors $B${n}F ${AREIA} ${ESCURO}
  ${EndIf}
  ${QUADRO} $R1 $R2 $R3 $R4
  StrCpy $NB ${n}
!macroend
!define BOTAO "!insertmacro BOTAO"

; caixa de marcar: quadrado dourado, cheio quando ligado
!macro CAIXA x y texto var miolo acao l
  ${PX} $R1 ${x}
  IntOp $R1 $R1 + 0
  IntOp $R5 ${x} + 32
  IntOp $R6 ${y} - 2
  ${POE} Link $R5 $R6 ${l} 24 "${texto}"
  ${COR} $R0 ${AREIA} ${FUNDO} $F1
  ${NSD_OnClick} $R0 ${acao}
  IntOp $R5 ${x} + 4
  IntOp $R6 ${y} + 4
  ${POE} Label $R5 $R6 12 12 ""
  StrCpy ${miolo} $R0
  ${FUNDAO} $R0
  ${NSD_OnClick} $R0 ${acao}
  !insertmacro PINTA ${var} ${miolo}
  ${PX} $R1 ${x}
  ${PX} $R2 ${y}
  ${PX} $R3 20
  ${QUADRO} $R1 $R2 $R3 $R3
!macroend
!define CAIXA "!insertmacro CAIXA"
!macro PINTA var miolo
  ${If} ${var} = 1
    SetCtlColors ${miolo} "" E6BD78
  ${Else}
    SetCtlColors ${miolo} "" ${ESCURO}
  ${EndIf}
  System::Call 'user32::InvalidateRect(p ${miolo}, p 0, i 1)'
!macroend
!macro TROCA var miolo
  Pop $R0
  IntOp ${var} 1 - ${var}
  !insertmacro PINTA ${var} ${miolo}
!macroend

; ---------- desenha um jpg do pacote no tamanho exato da tela
!macro ARTE un
Function ${un}MostraArte ; $Arte = nome do arquivo sem .jpg
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  ${PX} $6 340
  ${PX} $7 540
  System::Call '*(i 1, p 0, i 0, i 0) p .r0'
  System::Call 'gdiplus::GdiplusStartup(*p .r1, p r0, p 0) i .r2'
  System::Free $0
  ${If} $2 = 0
    System::Call 'gdiplus::GdipCreateBitmapFromFile(w "$PLUGINSDIR\$Arte.jpg", *p .r3) i .r2'
    ${If} $2 = 0
      System::Call 'gdiplus::GdipCreateBitmapFromScan0(i r6, i r7, i 0, i 0x26200A, p 0, *p .r4)'
      System::Call 'gdiplus::GdipGetImageGraphicsContext(p r4, *p .r5)'
      System::Call 'gdiplus::GdipSetInterpolationMode(p r5, i 7)'
      System::Call 'gdiplus::GdipSetPixelOffsetMode(p r5, i 2)'
      System::Call 'gdiplus::GdipDrawImageRectI(p r5, p r3, i 0, i 0, i r6, i r7)'
      System::Call 'gdiplus::GdipCreateHBITMAPFromBitmap(p r4, *p .r2, i 0xFF000000)'
      System::Call 'gdiplus::GdipDeleteGraphics(p r5)'
      System::Call 'gdiplus::GdipDisposeImage(p r4)'
      System::Call 'gdiplus::GdipDisposeImage(p r3)'
      SendMessage $HArte ${STM_SETIMAGE} 0 $2 $0
      ${If} $0 <> 0
        System::Call 'gdi32::DeleteObject(p r0)'
      ${EndIf}
    ${EndIf}
    System::Call 'gdiplus::GdiplusShutdown(p r1)'
  ${EndIf}
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

; ---------- janela: lado esquerdo com a arte, lado direito com as paginas
Function ${un}Janela
  System::Call 'user32::GetDC(p 0) p .r0'
  System::Call 'gdi32::GetDeviceCaps(p r0, i 88) i .s'
  Pop $Dpi
  System::Call 'user32::ReleaseDC(p 0, p r0)'
  ${If} $Dpi < 96
    StrCpy $Dpi 96
  ${EndIf}
  ; em tela pequena com escala grande, encolhe para caber
  System::Call 'user32::GetSystemMetrics(i 1) i .r1'
  IntOp $2 620 * $Dpi
  IntOp $2 $2 / 96
  ${If} $2 > $1
    IntOp $Dpi $1 * 96
    IntOp $Dpi $Dpi / 640
  ${EndIf}
  ; fontes do jogo, usadas so enquanto o instalador esta aberto
  System::Call 'gdi32::AddFontResourceExW(w "$PLUGINSDIR\limelight.ttf", i 0x10, p 0)'
  System::Call 'gdi32::AddFontResourceExW(w "$PLUGINSDIR\barlow400.ttf", i 0x10, p 0)'
  System::Call 'gdi32::AddFontResourceExW(w "$PLUGINSDIR\barlow600.ttf", i 0x10, p 0)'
  !insertmacro FONTE $F1 19 400 "Barlow Condensed"
  !insertmacro FONTE $F2 20 400 "Barlow Condensed SemiBold"
  !insertmacro FONTE $F3 36 400 "Limelight"
  !insertmacro FONTE $F4 16 400 "Barlow Condensed"
  ; esconde tudo o que vem no modelo antigo
  GetDlgItem $2 $HWNDPARENT 1018
  System::Call 'user32::GetWindow(p $HWNDPARENT, i 5) p .r0'
  ${DoWhile} $0 <> 0
    ${If} $0 <> $2
      System::Call 'user32::SetWindowPos(p r0, p 0, i -3000, i -3000, i 1, i 1, i 0x14)'
    ${EndIf}
    System::Call 'user32::GetWindow(p r0, i 2) p .r0'
  ${Loop}
  SetCtlColors $HWNDPARENT "" ${FUNDO}
  ; tamanho por dentro 880 x 540, no meio da tela
  ${PX} $R1 880
  ${PX} $R2 540
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16) i .r3'
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -20) i .r4'
  System::Call '*(i 0, i 0, i $R1, i $R2) p .r5'
  System::Call 'user32::AdjustWindowRectEx(p r5, i r3, i 0, i r4)'
  System::Call '*$5(i .r6, i .r7, i .r8, i .r9)'
  System::Free $5
  IntOp $8 $8 - $6
  IntOp $9 $9 - $7
  System::Call 'user32::GetSystemMetrics(i 0) i .r1'
  System::Call 'user32::GetSystemMetrics(i 1) i .r2'
  IntOp $1 $1 - $8
  IntOp $1 $1 / 2
  IntOp $2 $2 - $9
  IntOp $2 $2 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i r8, i r9, i 0x14)'
  ; barra do titulo escura, da cor do jogo no Windows 11
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x000A081A, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, *i 0x00CBE8F6, i 4)'
  ${PX} $6 340
  ${PX} $7 540
  GetDlgItem $0 $HWNDPARENT 1018
  System::Call 'user32::SetWindowPos(p r0, p 0, i r6, i 0, i r7, i r7, i 0x14)'
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i r6, i r7, p $HWNDPARENT, p 0, p 0, p 0) p .s'
  Pop $HArte
  Call ${un}MostraArte
FunctionEnd

; brilho do botao quando o mouse passa ou quando o Tab chega nele
Function ${un}Brilho
  Push $0
  Push $1
  Push $2
  Push $3
  System::Call '*(i, i) p .r0'
  System::Call 'user32::GetCursorPos(p r0)'
  System::Call '*$0(i .r1, i .r2)'
  System::Free $0
  System::Call 'user32::WindowFromPoint(i r1, i r2) p .r3'
  System::Call 'user32::GetFocus() p .r2'
  !insertmacro ACENDE 1
  !insertmacro ACENDE 2
  !insertmacro ACENDE 3
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd
Function ${un}Pagina ; comeca uma pagina vazia
  StrCpy $NB 0
  StrCpy $B1L 0
  StrCpy $B2L 0
  StrCpy $B3L 0
  nsDialogs::Create 1018
  Pop $Pag
  SetCtlColors $Pag "" ${FUNDO}
  ${PX} $6 540
  System::Call 'user32::SetWindowPos(p $Pag, p 0, i 0, i 0, i r6, i r6, i 0x16)'
FunctionEnd
Function ${un}Mostra
  ${NSD_CreateTimer} ${un}Brilho 60
  SendMessage $Pag ${WM_NEXTDLGCTL} $B1L 1
  nsDialogs::Show
  ${NSD_KillTimer} ${un}Brilho
FunctionEnd
Function ${un}Avanca
  Pop $R0
  SendMessage $HWNDPARENT 0x408 1 0
FunctionEnd
!if "${un}" == ""
Function Volta
  Pop $R0
  SendMessage $HWNDPARENT 0x408 -1 0
FunctionEnd
!endif
Function ${un}Cancela
  Pop $R0
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd
; pagina do trabalho: a nossa barra no lugar da padrao
Function ${un}Obra
  FindWindow $Pag "#32770" "" $HWNDPARENT
  ${PX} $6 540
  System::Call 'user32::SetWindowPos(p $Pag, p 0, i 0, i 0, i r6, i r6, i 0x16)'
  SetCtlColors $Pag "" ${FUNDO}
  System::Call 'user32::GetWindow(p $Pag, i 5) p .r0'
  ${DoWhile} $0 <> 0
    System::Call 'user32::ShowWindow(p r0, i 0)'
    System::Call 'user32::GetWindow(p r0, i 2) p .r0'
  ${Loop}
  !insertmacro SOLTO 44 190 452 56 "$Tmp" ${CREME} $F3
  !insertmacro SOLTO 44 300 452 26 "Preparando..." ${AREIA} $F1
  StrCpy $Frase $R0
  ${PX} $R1 47
  ${PX} $R2 269
  ${PX} $R3 446
  ${PX} $R4 12
  System::Call 'user32::CreateWindowExW(i 0, w "msctls_progress32", w "", i 0x54000001, i $R1, i $R2, i $R3, i $R4, p $Pag, p 0, p 0, p 0) p .s'
  Pop $Barra
  System::Call 'uxtheme::SetWindowTheme(p $Barra, w " ", w " ")'
  System::Call 'user32::GetWindowLongW(p $Barra, i -20) i .r3'
  IntOp $3 $3 & 0xFFFDFDFF
  System::Call 'user32::SetWindowLongW(p $Barra, i -20, i r3)'
  System::Call 'user32::SetWindowPos(p $Barra, p 0, i 0, i 0, i 0, i 0, i 0x37)'
  SendMessage $Barra 0x406 0 1000
  SendMessage $Barra 0x409 0 0x004E92C6
  SendMessage $Barra 0x2001 0 0x00110E2A
  !insertmacro SOLTO 44 266 452 1 "" ${AREIA} $F1
  SetCtlColors $R0 "" ${OURO}
  !insertmacro SOLTO 44 283 452 1 "" ${AREIA} $F1
  SetCtlColors $R0 "" ${OURO}
  !insertmacro SOLTO 44 267 1 16 "" ${AREIA} $F1
  SetCtlColors $R0 "" ${OURO}
  !insertmacro SOLTO 495 267 1 16 "" ${AREIA} $F1
  SetCtlColors $R0 "" ${OURO}
FunctionEnd
!macroend
!macro SOLTO x y l a texto tom fonte
  ${PX} $R1 ${x}
  ${PX} $R2 ${y}
  ${PX} $R3 ${l}
  ${PX} $R4 ${a}
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "${texto}", i 0x54000000, i $R1, i $R2, i $R3, i $R4, p $Pag, p 0, p 0, p 0) p .s'
  Pop $R0
  ${COR} $R0 ${tom} ${FUNDO} ${fonte}
!macroend
!macro FONTE var alt peso nome
  ${PX} $0 ${alt}
  IntOp $0 0 - $0
  System::Call 'gdi32::CreateFontW(i r0, i 0, i 0, i 0, i ${peso}, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "${nome}") p .s'
  Pop ${var}
!macroend
!macro ACENDE n
  ${If} $B${n}L <> 0
    StrCpy $0 0
    ${If} $3 = $B${n}L
    ${OrIf} $3 = $B${n}F
      StrCpy $0 1
    ${EndIf}
    ; bit 2 guarda como esta pintado agora
    IntOp $1 $B${n}S & 2
    IntOp $1 $1 / 2
    ${If} $0 <> $1
      IntOp $B${n}S $B${n}S & 1
      ${If} $0 = 1
        IntOp $B${n}S $B${n}S | 2
        SetCtlColors $B${n}L FFFFFF ${VIVO}
        SetCtlColors $B${n}F FFFFFF ${VIVO}
      ${ElseIf} $B${n}S = 1
        SetCtlColors $B${n}L ${CREME} ${VINHO}
        SetCtlColors $B${n}F ${CREME} ${VINHO}
      ${Else}
        SetCtlColors $B${n}L ${AREIA} ${ESCURO}
        SetCtlColors $B${n}F ${AREIA} ${ESCURO}
      ${EndIf}
      System::Call 'user32::InvalidateRect(p $B${n}F, p 0, i 1)'
      System::Call 'user32::InvalidateRect(p $B${n}L, p 0, i 1)'
    ${EndIf}
  ${EndIf}
!macroend
!insertmacro ARTE ""
!insertmacro ARTE "un."

Page custom pInicio
Page custom pRegras
Page custom pPasta
Page instfiles "" Obra0
Page custom pFim
UninstPage custom un.pInicio
UninstPage instfiles "" un.Obra0
UninstPage custom un.pFim

; ---------- instalar
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "O ${NOME} precisa do Windows 10 ou 11 de 64 bits."
    Abort
  ${EndIf}
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "ChoccoFunInstalador") p .r1 ?e'
  Pop $0
  ${If} $0 = 183
    MessageBox MB_OK|MB_ICONINFORMATION "O instalador já está aberto."
    Abort
  ${EndIf}
  StrCpy $Aceito 0
  StrCpy $AMesa 1
  StrCpy $AMenu 1
  StrCpy $Abre 1
  InitPluginsDir
  SetOutPath $PLUGINSDIR
  File "fontes\limelight.ttf"
  File "fontes\barlow400.ttf"
  File "fontes\barlow600.ttf"
  File "arte\inicio.jpg"
  File "arte\recepcao.jpg"
  File "arte\peneira.jpg"
  File "arte\fachada.jpg"
  File "arte\fachada30.jpg"
  StrCpy $Arte inicio
FunctionEnd
Function .onGUIInit
  Call Janela
FunctionEnd
Function .onUserAbort
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Sair da instalação do ${NOME}?" IDYES +2
  Abort
FunctionEnd

Function pInicio
  StrCpy $Arte inicio
  Call MostraArte
  Call Pagina
  ${FALA} 44 64 452 50 "A visita vai começar" ${CREME} $F3
  ${FALA} 44 134 452 80 "Este programa instala o ${NOME} no seu computador. É rápido e não precisa de internet." ${AREIA} $F1
  ${FALA} 44 222 452 100 "Este jogo tem clarões e luzes piscando, que podem fazer mal a quem tem epilepsia ou sensibilidade à luz. É um jogo de terror, não recomendado para crianças." E6BD78 $F1
  ${FALA} 44 404 452 24 "Versão de teste ${VERSAO}   |   Espaço necessário: ${TAMANHO_MB} MB" 9B8F80 $F4
  ${BOTAO} 1 306 454 190 46 "Continuar" 1 Avanca
  ${BOTAO} 2 44 454 120 46 "Sair" 0 Cancela
  Call Mostra
FunctionEnd

Function pRegras
  StrCpy $Arte recepcao
  Call MostraArte
  Call Pagina
  ${FALA} 44 40 452 46 "Antes de entrar" ${CREME} $F3
  ${FALA} 44 96 452 50 "O ${NOME} é da Team Ross. Você pode instalar e jogar no seu computador." ${AREIA} $F1
  ${FALA} 44 150 452 50 "Não pode vender o jogo, nem publicar cópias ou partes dele como se fossem suas." ${AREIA} $F1
  ${FALA} 44 204 452 50 "Esta é uma versão de teste. Pode ter erros, e partes do jogo ainda vão mudar." ${AREIA} $F1
  ${FALA} 44 258 452 50 "O jogo não usa internet e não recolhe dados. O jogo salvo fica só neste computador." ${AREIA} $F1
  ${FALA} 44 312 452 78 "A história é inventada. Qualquer semelhança com pessoas, empresas ou fatos reais é mera coincidência. As licenças de terceiros ficam na pasta do jogo." ${AREIA} $F1
  ${CAIXA} 44 402 "Li e concordo" $Aceito $C1F cRegras 300
  ${FALA} 44 428 452 22 "" FF9A7D $F4
  StrCpy $Aviso $R0
  ${BOTAO} 1 306 454 190 46 "Continuar" 1 aRegras
  ${BOTAO} 2 44 454 120 46 "Voltar" 0 Volta
  Call Mostra
FunctionEnd
Function cRegras
  !insertmacro TROCA $Aceito $C1F
  ${NSD_SetText} $Aviso ""
FunctionEnd
Function aRegras
  Pop $R0
  ${If} $Aceito = 1
    SendMessage $HWNDPARENT 0x408 1 0
  ${Else}
    ${NSD_SetText} $Aviso "Marque a caixa para continuar."
  ${EndIf}
FunctionEnd

Function pPasta
  StrCpy $Arte fachada
  Call MostraArte
  Call Pagina
  ${FALA} 44 64 452 50 "Onde instalar" ${CREME} $F3
  ${FALA} 44 134 452 56 "Se não souber, deixe como está." ${AREIA} $F1
  ; campo: o texto no meio e duas faixas da mesma cor em cima e embaixo
  ${PX} $R1 46
  ${PX} $R2 183
  ${PX} $R3 448
  ${PX} $R4 26
  nsDialogs::CreateControl EDIT 0x54010080 0 $R1 $R2 $R3 $R4 "$INSTDIR"
  Pop $Pasta
  ${COR} $Pasta ${CREME} ${ESCURO} $F1
  ${PX} $R5 8
  IntOp $R5 $R5 * 65537
  SendMessage $Pasta 0xD3 3 $R5
  ${POE} Label 46 178 448 5 ""
  SetCtlColors $R0 "" ${ESCURO}
  ${POE} Label 46 209 448 5 ""
  SetCtlColors $R0 "" ${ESCURO}
  ${PX} $R1 44
  ${PX} $R2 176
  ${PX} $R3 452
  ${PX} $R4 40
  ${QUADRO} $R1 $R2 $R3 $R4
  ${CAIXA} 44 290 "Criar atalho na área de trabalho" $AMesa $C1F cMesa 380
  ${CAIXA} 44 326 "Criar atalho no menu Iniciar" $AMenu $C2F cMenu 380
  ${FALA} 44 364 452 78 "" FF9A7D $F1
  StrCpy $Aviso $R0
  ${BOTAO} 1 306 454 190 46 "Instalar" 1 aPasta
  ${BOTAO} 2 44 454 120 46 "Voltar" 0 Volta
  ${BOTAO} 3 336 228 160 38 "Escolher pasta" 0 cPasta
  Call Mostra
FunctionEnd
Function cMesa
  !insertmacro TROCA $AMesa $C1F
FunctionEnd
Function cMenu
  !insertmacro TROCA $AMenu $C2F
FunctionEnd
Function cPasta
  Pop $R0
  ${NSD_GetText} $Pasta $0
  nsDialogs::SelectFolderDialog "Escolha onde instalar o ${NOME}" "$0"
  Pop $0
  ${If} $0 != error
    ; o jogo sempre fica numa pasta so dele
    ${GetFileName} "$0" $1
    ${If} $1 != "${NOME}"
      StrCpy $2 $0 1 -1
      ${If} $2 == "\"
        StrCpy $0 $0 -1
      ${EndIf}
      StrCpy $0 "$0\${NOME}"
    ${EndIf}
    ${NSD_SetText} $Pasta $0
    ${NSD_SetText} $Aviso ""
  ${EndIf}
FunctionEnd
Function aPasta
  Pop $R0
  ${NSD_GetText} $Pasta $0
  ${Do}
    StrCpy $2 $0 1 -1
    ${If} $2 == "\"
    ${OrIf} $2 == " "
      StrCpy $0 $0 -1
    ${Else}
      ${ExitDo}
    ${EndIf}
  ${Loop}
  StrCpy $2 $0 2 1
  ${If} $2 != ":\"
    ${NSD_SetText} $Aviso "Escreva a pasta inteira, por exemplo C:\Jogos\${NOME}."
    Return
  ${EndIf}
  ${GetFileName} "$0" $1
  ${If} $1 != "${NOME}"
    StrCpy $0 "$0\${NOME}"
    ${NSD_SetText} $Pasta $0
  ${EndIf}
  StrCpy $2 $0 3
  ${DriveSpace} "$2" "/D=F /S=M" $3
  ${If} $3 != ""
  ${AndIf} $3 < ${LIVRE_MB}
    ${NSD_SetText} $Aviso "Falta espaço nesse disco. O jogo precisa de ${LIVRE_MB} MB livres para instalar e há $3 MB."
    Return
  ${EndIf}
  ; testa se da para gravar antes de comecar
  ClearErrors
  CreateDirectory "$0"
  FileOpen $4 "$0\teste.tmp" w
  ${If} ${Errors}
    RMDir "$0"
    ${NSD_SetText} $Aviso "O Windows não deixa gravar nessa pasta. Escolha outra, ou use a que já vinha escrita."
    Return
  ${EndIf}
  FileClose $4
  Delete "$0\teste.tmp"
  StrCpy $INSTDIR $0
  Call Aberto
  Pop $1
  ${If} $1 = 1
    ${NSD_SetText} $Aviso "O ${NOME} está aberto. Feche o jogo e tente de novo."
    Return
  ${EndIf}
  SendMessage $HWNDPARENT 0x408 1 0
FunctionEnd
!macro ABERTO un
Function ${un}Aberto ; devolve 1 se o jogo estiver rodando nessa pasta
  StrCpy $1 0
  ${If} ${FileExists} "$INSTDIR\${NOME}.exe"
    ClearErrors
    FileOpen $2 "$INSTDIR\${NOME}.exe" a
    ${If} ${Errors}
      StrCpy $1 1
    ${Else}
      FileClose $2
    ${EndIf}
  ${EndIf}
  ClearErrors
  Push $1
FunctionEnd
!macroend
!insertmacro ABERTO ""
!insertmacro ABERTO "un."

Function Obra0
  StrCpy $Tmp "Abrindo a fábrica"
  StrCpy $Arte peneira
  Call MostraArte
  Call Obra
FunctionEnd
Function Andamento ; o extrator chama aqui com feito e total
  Pop $R8
  Pop $R9
  ${If} $Barra = 0
    Return
  ${EndIf}
  ; em pedacos de 1 MB para caber na conta de 32 bits
  System::Int64Op $R8 / 1048576
  Pop $R8
  System::Int64Op $R9 / 1048576
  Pop $R9
  ${If} $R9 < 1
    StrCpy $R9 1
  ${EndIf}
  IntOp $R7 $R8 * 1000
  IntOp $R7 $R7 / $R9
  SendMessage $Barra 0x402 $R7 0
  IntOp $R7 $R7 / 10
  ${If} $R7 > 55
  ${AndIf} $Fase = 0
    StrCpy $Fase 1
    StrCpy $Arte fachada30
    Call MostraArte
  ${EndIf}
  SendMessage $Frase ${WM_SETTEXT} 0 "STR:Copiando o jogo: $R7%"
FunctionEnd

Section "Jogo"
  StrCpy $Fase 0
  Call Aberto
  Pop $1
  ${If} $1 = 1
    MessageBox MB_OK|MB_ICONSTOP "O ${NOME} está aberto. Feche o jogo e instale de novo." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; tira os arquivos da versao antiga. O jogo salvo mora em outra pasta e nao e tocado
  ${If} ${FileExists} "$INSTDIR\${NOME}.exe"
    !include "${LISTA}"
  ${EndIf}
  ClearErrors
  SetOutPath "$PLUGINSDIR"
  SetCompress off
  File /oname=$PLUGINSDIR\jogo.7z "${PACOTE}"
  SetCompress auto
  SetOutPath "$INSTDIR"
  GetFunctionAddress $R9 Andamento
  nsis7z::ExtractWithCallback "$PLUGINSDIR\jogo.7z" $R9
  Delete "$PLUGINSDIR\jogo.7z"
  ${IfNot} ${FileExists} "$INSTDIR\${NOME}.exe"
  ${OrIfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    MessageBox MB_OK|MB_ICONSTOP "Não deu para copiar todos os arquivos. Veja se há espaço no disco e se o antivírus não bloqueou, e tente de novo." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  SendMessage $Frase ${WM_SETTEXT} 0 "STR:Criando os atalhos"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  ${If} $AMesa = 1
    CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\${NOME}.exe" 0 SW_SHOWNORMAL "" "Jogar ${NOME}"
  ${EndIf}
  ${If} $AMenu = 1
    CreateShortCut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\${NOME}.exe" 0 SW_SHOWNORMAL "" "Jogar ${NOME}"
  ${EndIf}
  WriteRegStr HKCU "${CHAVE}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "Publisher" "Team Ross"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\${NOME}.exe,0"
  WriteRegStr HKCU "${CHAVE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegStr HKCU "${CHAVE}" "QuietUninstallString" '"$INSTDIR\Desinstalar.exe" /S'
  WriteRegDWORD HKCU "${CHAVE}" "EstimatedSize" ${TAMANHO_KB}
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
  ; em notebook com duas placas de video, pede ao Windows a placa mais forte
  WriteRegStr HKCU "${PLACA}" "$INSTDIR\${NOME}.exe" "GpuPreference=2;"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Function pFim
  StrCpy $Arte inicio
  Call MostraArte
  Call Pagina
  ${FALA} 44 64 452 50 "Tudo pronto" ${CREME} $F3
  ${FALA} 44 134 452 56 "O ${NOME} está instalado. Fica melhor no escuro e com fone." ${AREIA} $F1
  ${FALA} 44 190 452 56 "O jogo abre em tela cheia. Aperte F11 para mudar para janela." ${AREIA} $F1
  ${CAIXA} 44 262 "Abrir o jogo agora" $Abre $C1F cAbre 300
  ${BOTAO} 1 306 454 190 46 "Concluir" 1 aFim
  GetDlgItem $0 $HWNDPARENT 3
  EnableWindow $0 0
  Call Mostra
FunctionEnd
Function cAbre
  !insertmacro TROCA $Abre $C1F
FunctionEnd
Function aFim
  Pop $R0
  ${If} $Abre = 1
    SetOutPath "$INSTDIR"
    Exec '"$INSTDIR\${NOME}.exe"'
  ${EndIf}
  SendMessage $HWNDPARENT 0x408 1 0
FunctionEnd

; ---------- desinstalar
Function un.onInit
  StrCpy $Apaga 0
  InitPluginsDir
  SetOutPath $PLUGINSDIR
  File "fontes\limelight.ttf"
  File "fontes\barlow400.ttf"
  File "fontes\barlow600.ttf"
  File "arte\fachada.jpg"
  File "arte\recepcao.jpg"
  StrCpy $Arte fachada
FunctionEnd
Function un.onGUIInit
  Call un.Janela
FunctionEnd
Function un.pInicio
  Call un.Pagina
  ${FALA} 44 64 452 50 "Remover o ${NOME}" ${CREME} $F3
  ${FALA} 44 134 452 56 "O jogo vai sair deste computador. O seu jogo salvo fica guardado, caso você queira voltar." ${AREIA} $F1
  ${CAIXA} 44 206 "Apagar também o jogo salvo e as configurações" $Apaga $C1F un.cApaga 400
  ${FALA} 44 250 452 70 "" FF9A7D $F1
  StrCpy $Aviso $R0
  ${BOTAO} 1 306 454 190 46 "Remover" 1 un.aInicio
  ${BOTAO} 2 44 454 120 46 "Cancelar" 0 un.Cancela
  Call un.Mostra
FunctionEnd
Function un.cApaga
  !insertmacro TROCA $Apaga $C1F
  ${If} $Apaga = 1
    ${NSD_SetText} $Aviso "Isto apaga o seu avanço no jogo e não tem volta."
  ${Else}
    ${NSD_SetText} $Aviso ""
  ${EndIf}
FunctionEnd
Function un.aInicio
  Pop $R0
  Call un.Aberto
  Pop $1
  ${If} $1 = 1
    ${NSD_SetText} $Aviso "O ${NOME} está aberto. Feche o jogo e tente de novo."
    Return
  ${EndIf}
  SendMessage $HWNDPARENT 0x408 1 0
FunctionEnd
Function un.Obra0
  StrCpy $Tmp "Fechando a fábrica"
  Call un.Obra
  SendMessage $Frase ${WM_SETTEXT} 0 "STR:Removendo os arquivos"
  SendMessage $Barra 0x402 300 0
FunctionEnd
Section "Uninstall"
  SetAutoClose true
  Call un.Aberto
  Pop $1
  ${If} $1 = 1
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; apaga so os arquivos que o jogo colocou, nunca a pasta inteira
  !include "${LISTA}"
  Delete "$INSTDIR\Desinstalar.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\${NOME}.lnk"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  DeleteRegKey HKCU "${CHAVE}"
  DeleteRegValue HKCU "${PLACA}" "$INSTDIR\${NOME}.exe"
  ${If} $Apaga = 1
    RMDir /r "$APPDATA\${NOME}"
  ${EndIf}
  SendMessage $Barra 0x402 1000 0
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
Function un.pFim
  StrCpy $Arte recepcao
  Call un.MostraArte
  Call un.Pagina
  ${FALA} 44 64 452 50 "A visita acabou" ${CREME} $F3
  ${If} $Apaga = 1
    ${FALA} 44 134 452 56 "O ${NOME} e o jogo salvo foram removidos." ${AREIA} $F1
  ${Else}
    ${FALA} 44 134 452 56 "O ${NOME} foi removido. O seu jogo salvo continua guardado." ${AREIA} $F1
  ${EndIf}
  ${BOTAO} 1 306 454 190 46 "Fechar" 1 un.Avanca
  Call un.Mostra
FunctionEnd
