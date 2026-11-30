import { useEffect, useRef, useState } from 'react';
import { Home, Navigation, ShieldAlert, UserPlus, X } from 'lucide-react';
import type {
  BrLootChest,
  BrLootDrop,
  ChestSpawn,
  HouseListing,
  PlayerState,
  TimeOfDay,
  VehicleState,
  VideoItem,
} from '../shared/types';
import { AuthModal } from './components/AuthModal';
import { AvatarModal } from './components/AvatarModal';
import { BattleRoyaleHud } from './components/BattleRoyaleHud';
import { CityCanvas, type TeleportTarget, type TouchInputState } from './components/CityCanvas';
import { FoodInventoryModal } from './components/FoodInventoryModal';
import { FriendsModal } from './components/FriendsModal';
import { GiftCardsModal } from './components/GiftCardsModal';
import { HousesModal } from './components/HousesModal';
import { HudOverlay } from './components/HudOverlay';
import { OwnerDashboard } from './components/OwnerDashboard';
import { VirtualSmartphone } from './components/VirtualSmartphone';
import { WardrobeModal } from './components/WardrobeModal';
import { VideoAudioSynth } from './engine/videoEngine';
import { useMultiplayer } from './hooks/useMultiplayer';

export default function App() {
  const {
    connected,
    selfId,
    selfPlayer,
    gameMode,
    players,
    playersRef,
    chatMessages,
    videos,
    skins,
    watchTogether,
    likedIds,
    micEnabled,
    isSpeaking,
    voiceNotice,
    authUser,
    authToken,
    setAuthUser,
    activityFeed,
    setActivityFeed,
    kickedNotice,
    houses,
    setHouses,
    chests,
    vehicles,
    vehiclesRef,
    consumables,
    inventory,
    setInventory,
    friends,
    giftCards,
    energy,
    hunger,
    activeBuff,
    toastNotice,
    houseInvite,
    dismissHouseInvite,
    brState,
    brStateRef,
    brLastShot,
    brRewardSummary,
    dismissBrReward,
    showToast,
    refreshSkins,
    refreshInventory,
    refreshFriends,
    refreshGiftCards,
    bindAuthSession,
    logoutSession,
    toggleMic,
    updateVoiceProximity,
    sendMove,
    updateAvatar,
    triggerEmote,
    sendChat,
    likeVideo,
    commentVideo,
    shareVideo,
    selectWatchVideo,
    openChest,
    enterVehicle,
    exitVehicle,
    sendVehicleMove,
    refuelVehicle,
    consumeFoodItem,
    applyMeterDrain,
    switchGameMode,
    joinBrQueue,
    leaveBrQueue,
    startBrMatchNow,
    openBrChest,
    pickupBrLoot,
    selectBrWeapon,
    useBrMed,
    shootBr,
  } = useMultiplayer();

  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [zone, setZone] = useState('Central Plaza');
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneVideoId, setPhoneVideoId] = useState<string | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [housesModalOpen, setHousesModalOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [giftCardsModalOpen, setGiftCardsModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [ownerDashboardOpen, setOwnerDashboardOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerState | null>(null);
  const [addingFriendId, setAddingFriendId] = useState<string | null>(null);

  const [nearScreenLabel, setNearScreenLabel] = useState<string | null>(null);
  const [nearLiftDir, setNearLiftDir] = useState<'up' | 'down' | null>(null);
  const [nearChest, setNearChest] = useState<ChestSpawn | null>(null);
  const [nearVehicle, setNearVehicle] = useState<VehicleState | null>(null);
  const [nearGasPump, setNearGasPump] = useState(false);
  const [nearHouse, setNearHouse] = useState<HouseListing | null>(null);
  const [nearVendor, setNearVendor] = useState<string | null>(null);
  const [nearPortal, setNearPortal] = useState(false);
  const [nearBrChest, setNearBrChest] = useState<BrLootChest | null>(null);
  const [nearBrLoot, setNearBrLoot] = useState<BrLootDrop | null>(null);

  const [screenAudioOn, setScreenAudioOn] = useState(false);
  const [teleportTarget, setTeleportTarget] = useState<TeleportTarget | null>(null);

  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpRequested: false,
  });

  const screenAudioSynthRef = useRef<VideoAudioSynth | null>(null);

  const activeWatchVideo =
    videos.find((v) => v.id === watchTogether.videoId) ?? videos[0];

  const activeVehicle =
    selfPlayer?.vehicleId && vehicles[selfPlayer.vehicleId]
      ? vehicles[selfPlayer.vehicleId]
      : null;

  const inventoryCount = inventory.reduce((sum, entry) => sum + entry.quantity, 0);
  const pendingFriendCount = friends.filter(
    (f) => f.status === 'pending_incoming',
  ).length;

  // Hidden Owner Dashboard keyboard shortcut: Ctrl + Shift + O
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyO') {
        e.preventDefault();
        if (authUser?.role === 'owner') {
          setOwnerDashboardOpen((prev) => !prev);
        } else if (!authUser) {
          setAuthModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser]);

  // Close owner panel automatically if user signs out or loses owner role
  useEffect(() => {
    if (ownerDashboardOpen && authUser?.role !== 'owner') {
      setOwnerDashboardOpen(false);
    }
  }, [authUser?.role, ownerDashboardOpen]);

  // Play city billboard / hangout TV audio when user enables it near a screen (and smartphone is closed)
  useEffect(() => {
    if (!screenAudioSynthRef.current) {
      screenAudioSynthRef.current = new VideoAudioSynth();
    }
    const shouldPlay =
      screenAudioOn && !phoneOpen && Boolean(nearScreenLabel) && watchTogether.isPlaying;
    if (shouldPlay && activeWatchVideo) {
      screenAudioSynthRef.current.setPlayback(true, 0.75, activeWatchVideo.theme);
    } else {
      screenAudioSynthRef.current.setPlayback(
        false,
        0,
        activeWatchVideo?.theme ?? 'midnight_drift',
      );
    }
  }, [screenAudioOn, phoneOpen, nearScreenLabel, watchTogether.isPlaying, activeWatchVideo]);

  useEffect(() => {
    return () => {
      screenAudioSynthRef.current?.dispose();
    };
  }, []);

  const handleOpenPhone = (videoId?: string) => {
    setPhoneVideoId(videoId ?? watchTogether.videoId ?? null);
    setPhoneOpen(true);
  };

  const handleTeleport = (x: number, y: number, z: number, yaw?: number) => {
    setTeleportTarget({ x, y, z, yaw, nonce: Date.now() });
  };

  const handleShareToChat = (video: VideoItem) => {
    shareVideo(video.id);
    sendChat(`Check out "${video.title}" by ${video.creator}!`, video.id);
  };

  const handleAddFriendFromPlayer = async (target: PlayerState) => {
    if (!authToken) {
      setSelectedPlayer(null);
      setAuthModalOpen(true);
      return;
    }
    if (!target.userId) {
      showToast(`${target.name} is roaming as a guest and must sign in to add friends.`, 'warn');
      return;
    }
    setAddingFriendId(target.id);
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ targetUserId: target.userId }),
      });
      const data = (await res.json()) as { status?: string; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Could not send friend request', 'warn');
      } else {
        await refreshFriends();
        showToast(
          data.status === 'accepted'
            ? `You and ${target.name} are now friends!`
            : `Friend request sent to ${target.name}!`,
          'success',
        );
        setSelectedPlayer(null);
      }
    } catch {
      showToast('Network error sending friend request', 'warn');
    } finally {
      setAddingFriendId(null);
    }
  };

  const anyModalOpen =
    avatarModalOpen ||
    wardrobeOpen ||
    housesModalOpen ||
    friendsModalOpen ||
    foodModalOpen ||
    giftCardsModalOpen ||
    authModalOpen ||
    ownerDashboardOpen;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <CityCanvas
        selfId={selfId}
        gameMode={gameMode}
        players={players}
        playersRef={playersRef}
        chatMessages={chatMessages}
        videos={videos}
        watchTogether={watchTogether}
        timeOfDay={timeOfDay}
        houses={houses}
        chests={chests}
        vehiclesRef={vehiclesRef}
        activeBuff={activeBuff}
        brState={brState}
        brStateRef={brStateRef}
        brLastShot={brLastShot}
        touchInputRef={touchInputRef}
        teleportTarget={teleportTarget}
        onMove={sendMove}
        onZoneChange={setZone}
        onNearScreenChange={setNearScreenLabel}
        onScreenClick={() => handleOpenPhone(watchTogether.videoId)}
        onUpdateVoiceProximity={updateVoiceProximity}
        onNearLiftPadChange={setNearLiftDir}
        onNearChestChange={setNearChest}
        onNearVehicleChange={setNearVehicle}
        onNearGasPumpChange={setNearGasPump}
        onNearHouseChange={setNearHouse}
        onNearVendorChange={setNearVendor}
        onNearPortalChange={setNearPortal}
        onNearBrChestChange={setNearBrChest}
        onNearBrLootChange={setNearBrLoot}
        onOpenChest={openChest}
        onEnterVehicle={enterVehicle}
        onExitVehicle={exitVehicle}
        onVehicleMove={sendVehicleMove}
        onRefuelVehicle={refuelVehicle}
        onOpenHouses={() => setHousesModalOpen(true)}
        onOpenFood={() => setFoodModalOpen(true)}
        onEnterBrPortal={() => switchGameMode('br')}
        onOpenBrChest={openBrChest}
        onPickupBrLoot={pickupBrLoot}
        onSelectBrWeapon={selectBrWeapon}
        onUseBrMed={useBrMed}
        onShootBr={shootBr}
        onSelectPlayer={(player) => {
          if (gameMode === 'city') setSelectedPlayer(player);
        }}
        onMeterDrain={applyMeterDrain}
      />

      {gameMode === 'city' ? (
        <HudOverlay
          connected={connected}
          selfId={selfId}
          players={players}
          playerCount={Object.keys(players).length}
          zone={zone}
          timeOfDay={timeOfDay}
          onChangeTimeOfDay={setTimeOfDay}
          onTeleport={handleTeleport}
          onOpenAvatarModal={() => setAvatarModalOpen(true)}
          onOpenWardrobe={() => setWardrobeOpen(true)}
          onOpenHouses={() => setHousesModalOpen(true)}
          onOpenFriends={() => setFriendsModalOpen(true)}
          onOpenFood={() => setFoodModalOpen(true)}
          onOpenGiftCards={() => setGiftCardsModalOpen(true)}
          authUser={authUser}
          onOpenAuth={() => setAuthModalOpen(true)}
          onLogout={logoutSession}
          onOpenOwnerDashboard={() => {
            if (authUser?.role === 'owner') setOwnerDashboardOpen(true);
          }}
          micEnabled={micEnabled}
          isSpeaking={isSpeaking}
          voiceNotice={voiceNotice}
          onToggleMic={toggleMic}
          onTriggerEmote={triggerEmote}
          chatMessages={chatMessages}
          onSendChat={(text, recipientPlayerId) =>
            sendChat(text, undefined, recipientPlayerId)
          }
          onOpenPhoneWithVideo={handleOpenPhone}
          phoneOpen={phoneOpen}
          nearScreenLabel={nearScreenLabel}
          nearLiftDir={nearLiftDir}
          nearChest={nearChest}
          nearVehicle={nearVehicle}
          nearGasPump={nearGasPump}
          nearHouse={nearHouse}
          nearVendor={nearVendor}
          nearPortal={nearPortal}
          onSwitchToBr={() => switchGameMode('br')}
          activeVehicle={activeVehicle}
          energy={energy}
          hunger={hunger}
          activeBuff={activeBuff}
          inventoryCount={inventoryCount}
          pendingFriendCount={pendingFriendCount}
          onOpenChest={openChest}
          onEnterVehicle={enterVehicle}
          onExitVehicle={exitVehicle}
          onRefuelVehicle={refuelVehicle}
          watchTogether={watchTogether}
          activeWatchVideo={activeWatchVideo}
          screenAudioOn={screenAudioOn}
          onToggleScreenAudio={() => setScreenAudioOn((s) => !s)}
          touchInputRef={touchInputRef}
        />
      ) : (
        <BattleRoyaleHud
          selfId={selfId}
          selfPlayer={selfPlayer}
          players={players}
          authUser={authUser}
          brState={brState}
          brRewardSummary={brRewardSummary}
          nearBrChest={nearBrChest}
          nearBrLoot={nearBrLoot}
          chatMessages={chatMessages}
          phoneOpen={phoneOpen}
          anyModalOpen={anyModalOpen}
          touchInputRef={touchInputRef}
          onJoinQueue={joinBrQueue}
          onLeaveQueue={leaveBrQueue}
          onStartNow={startBrMatchNow}
          onOpenBrChest={openBrChest}
          onPickupBrLoot={pickupBrLoot}
          onSelectWeapon={selectBrWeapon}
          onUseMed={useBrMed}
          onTriggerEmote={triggerEmote}
          onSendChat={(text) => sendChat(text)}
          onOpenWardrobe={() => setWardrobeOpen(true)}
          onOpenPhone={() => handleOpenPhone()}
          onExitToCity={() => switchGameMode('city')}
          onDismissReward={dismissBrReward}
        />
      )}

      {/* Global Toast Notice */}
      {toastNotice && (
        <div
          className={`fixed top-32 right-4 z-40 max-w-sm rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl ${
            toastNotice.kind === 'success'
              ? 'bg-slate-950/95 border-emerald-400/50 text-emerald-200'
              : toastNotice.kind === 'warn'
                ? 'bg-slate-950/95 border-amber-400/50 text-amber-200'
                : 'bg-slate-950/95 border-cyan-400/50 text-cyan-100'
          }`}
        >
          {toastNotice.text}
        </div>
      )}

      {/* House Invite Banner */}
      {houseInvite && (
        <div className="fixed top-44 right-4 z-40 w-80 rounded-2xl bg-slate-950/95 border border-emerald-400/50 p-3.5 text-white shadow-2xl space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Home className="w-4 h-4" />
              <span>House Invite</span>
            </div>
            <button
              type="button"
              onClick={dismissHouseInvite}
              className="text-slate-400 hover:text-white"
              aria-label="Dismiss invite"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-200">
            <span className="font-semibold text-white">{houseInvite.fromName}</span> invited you
            inside <span className="font-semibold text-emerald-300">{houseInvite.houseName}</span>.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleTeleport(houseInvite.x, houseInvite.y, houseInvite.z, 0);
                dismissHouseInvite();
              }}
              className="flex-1 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Accept & Teleport</span>
            </button>
            <button
              type="button"
              onClick={dismissHouseInvite}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Clicked Remote Player Quick Card */}
      {selectedPlayer && (
        <div className="fixed bottom-28 right-4 z-40 w-72 rounded-2xl bg-slate-950/95 border border-cyan-400/40 p-4 text-white shadow-2xl space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">{selectedPlayer.name}</h3>
              <p className="text-[11px] text-slate-400">Zone: {selectedPlayer.zone}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlayer(null)}
              className="p-1 rounded-lg bg-slate-900 text-slate-400 hover:text-white"
              aria-label="Close player card"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={addingFriendId === selectedPlayer.id}
              onClick={() => handleAddFriendFromPlayer(selectedPlayer)}
              className="flex-1 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{selectedPlayer.userId ? 'Add Friend' : 'Guest Player'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleTeleport(
                  selectedPlayer.x + 2,
                  selectedPlayer.y,
                  selectedPlayer.z + 2,
                  selectedPlayer.rotationY,
                );
                setSelectedPlayer(null);
              }}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white flex items-center gap-1"
              title="Teleport near player"
            >
              <Navigation className="w-3.5 h-3.5 text-emerald-400" />
              <span>Join</span>
            </button>
          </div>
        </div>
      )}

      <VirtualSmartphone
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        videos={videos}
        initialVideoId={phoneVideoId}
        likedIds={likedIds}
        watchTogether={watchTogether}
        onLike={likeVideo}
        onComment={commentVideo}
        onShareToChat={handleShareToChat}
        onCastToCity={selectWatchVideo}
      />

      {selfPlayer && (
        <AvatarModal
          key={`${selfPlayer.id}-${avatarModalOpen}`}
          open={avatarModalOpen}
          onClose={() => setAvatarModalOpen(false)}
          currentName={selfPlayer.name}
          currentAvatar={selfPlayer.avatar}
          onSave={updateAvatar}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={bindAuthSession}
      />

      <WardrobeModal
        open={wardrobeOpen}
        onClose={() => setWardrobeOpen(false)}
        authUser={authUser}
        authToken={authToken}
        skins={skins}
        inventory={inventory}
        onOpenAuth={() => {
          setWardrobeOpen(false);
          setAuthModalOpen(true);
        }}
        onUserUpdated={setAuthUser}
        onInventoryUpdated={setInventory}
        onSkinsRefresh={refreshSkins}
      />

      <HousesModal
        open={housesModalOpen}
        onClose={() => setHousesModalOpen(false)}
        houses={houses}
        authUser={authUser}
        authToken={authToken}
        onOpenAuth={() => {
          setHousesModalOpen(false);
          setAuthModalOpen(true);
        }}
        onUserUpdated={setAuthUser}
        onHousesUpdated={setHouses}
        onTeleport={handleTeleport}
        onToast={showToast}
      />

      <FriendsModal
        open={friendsModalOpen}
        onClose={() => setFriendsModalOpen(false)}
        authUser={authUser}
        authToken={authToken}
        friends={friends}
        onRefreshFriends={refreshFriends}
        onOpenAuth={() => {
          setFriendsModalOpen(false);
          setAuthModalOpen(true);
        }}
        onTeleport={handleTeleport}
        onToast={showToast}
      />

      <FoodInventoryModal
        open={foodModalOpen}
        onClose={() => setFoodModalOpen(false)}
        authUser={authUser}
        authToken={authToken}
        consumables={consumables}
        inventory={inventory}
        energy={energy}
        hunger={hunger}
        activeBuff={activeBuff}
        onOpenAuth={() => {
          setFoodModalOpen(false);
          setAuthModalOpen(true);
        }}
        onOpenWardrobe={() => {
          setFoodModalOpen(false);
          setWardrobeOpen(true);
        }}
        onUserUpdated={setAuthUser}
        onInventoryUpdated={setInventory}
        onConsumeItem={consumeFoodItem}
        onToast={showToast}
      />

      <GiftCardsModal
        open={giftCardsModalOpen}
        onClose={() => setGiftCardsModalOpen(false)}
        authUser={authUser}
        authToken={authToken}
        skins={skins}
        giftCards={giftCards}
        onRefreshGiftCards={refreshGiftCards}
        onRefreshInventory={refreshInventory}
        onUserUpdated={setAuthUser}
        onOpenAuth={() => {
          setGiftCardsModalOpen(false);
          setAuthModalOpen(true);
        }}
        onToast={showToast}
      />

      {authUser?.role === 'owner' && (
        <OwnerDashboard
          open={ownerDashboardOpen}
          onClose={() => setOwnerDashboardOpen(false)}
          authUser={authUser}
          authToken={authToken}
          skins={skins}
          liveActivityFeed={activityFeed}
          onSetActivityFeed={setActivityFeed}
          onUserUpdated={setAuthUser}
        />
      )}

      {kickedNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-rose-500/40 p-6 text-white shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold">
              {kickedNotice.banned ? 'Account Suspended' : 'Disconnected from City'}
            </h2>
            <p className="text-sm text-slate-300">{kickedNotice.reason}</p>
            {!kickedNotice.banned && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
              >
                Rejoin PulseCity
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
