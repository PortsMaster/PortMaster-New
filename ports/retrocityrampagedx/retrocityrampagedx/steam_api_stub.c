/* SPDX-License-Identifier: MIT
 * Copyright (c) 2026
 *
 * Minimal libsteam_api stub for running Retro City Rampage DX without
 * the Steam client. Not a Steam emulator: it performs no ownership or
 * license checks and implements none. It only satisfies the init call
 * the Steam build gates startup on; everything else the game might
 * reach resolves to harmless no-ops.
 *
 * The game imports only the small Steam-internal API surface listed
 * below. Every interface pointer it hands out points at a vtable of
 * no-op functions. Each no-op returns the fake object itself, so
 * chained interface queries ("client->GetISteamXxx(...)") keep
 * resolving to a valid, callable interface. For boolean queries like
 * ISteamUser::BLoggedOn() the non-NULL value reads as "true", and for
 * the few string getters it reads as a short opaque identifier.
 * Achievements/stats/leaderboards silently do nothing.
 *
 * SteamInternal_ContextInit handling (invoking the game's own init
 * callback once, per the steam_api.h context-init struct) is adapted
 * from BinaryCounter's MIT-licensed Steam stub from the Papers,
 * Please PortMaster port, also used in Remnants of Naezith.
 */

#include <stdint.h>

/* Generous vtable so any method index resolves to the no-op. */
#define VTABLE_SIZE 512
static void *fake_vtable[VTABLE_SIZE];

/* Object the game sees as "the interface": first word is the vtable. */
static void *fake_object_storage[1];

static intptr_t steam_nop(void)
{
    return (intptr_t)fake_object_storage;
}

__attribute__((constructor))
static void steam_stub_init(void)
{
    for (int i = 0; i < VTABLE_SIZE; i++)
        fake_vtable[i] = (void *)steam_nop;
    fake_object_storage[0] = fake_vtable;
}

int SteamInternal_SteamAPI_Init(void)
{
    /* ESteamAPIInitResult: 0 == k_ESteamAPIInitResult_OK */
    return 0;
}

/* Matches the context-init struct steam_api.h places in the game's own
 * .bss: { void (*init)(void *ctx); uintptr_t counter; char ctx[] }.
 * The storage layout is the game's, so only its own callback fills it;
 * it calls back into the interface functions above, which hand it our
 * no-op object for every slot. */
struct context_init { void (*init)(void *ctx); uintptr_t counter; char ctx[]; };

void *SteamInternal_ContextInit(void *data)
{
    struct context_init *c = data;
    if (c->counter != 1) {
        c->counter = 1;
        if (c->init)
            c->init(c->ctx);
    }
    return c->ctx;
}

void *SteamInternal_CreateInterface(const char *version)
{
    (void)version;
    return fake_object_storage;
}

void *SteamInternal_FindOrCreateUserInterface(int user, const char *version)
{
    (void)user;
    (void)version;
    return fake_object_storage;
}

int SteamAPI_GetHSteamUser(void)
{
    return 1;
}

int SteamAPI_RestartAppIfNecessary(unsigned int appid)
{
    (void)appid;
    return 0;
}

void SteamAPI_RunCallbacks(void) {}
void SteamAPI_RegisterCallback(void *cb, int id) { (void)cb; (void)id; }
void SteamAPI_RegisterCallResult(void *cb, uint64_t id) { (void)cb; (void)id; }
void SteamAPI_UnregisterCallback(void *cb) { (void)cb; }
void SteamAPI_UnregisterCallResult(void *cb) { (void)cb; }
