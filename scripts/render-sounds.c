#include <stdio.h>
#include <string.h>
#include <windows.h>

#define MAX_EVENTS 2000
#define BLOCK 1024
#define RATE 48000
#define SPARE 1000

typedef struct { float x, y, z; } Vector;
typedef struct { Vector position, velocity, forward, up; } Attributes;
typedef struct { int parts[4]; } Id;
typedef struct { const char *name; unsigned id[2]; float low, high, usual; int type, flags; Id guid; } Parameter;
typedef int (*Function)();
typedef int (*SetParameter)(void *, const char *, float, int);

typedef struct { char path[256], parameter[128]; Id id; int length, looped, streamed, takes, blocks; } Event;

static HMODULE library;
static Event all[MAX_EVENTS];
static Id wanted[MAX_EVENTS];

static Function find(const char *name)
{
	Function found = (Function)GetProcAddress(library, name);
	if (!found) { fprintf(stderr, "%s is missing from fmodstudio.dll\n", name); exit(1); }
	return found;
}

static int call(const char *name, int result)
{
	if (result) { fprintf(stderr, "%s: error %d\n", name, result); exit(1); }
	return result;
}

#define FMOD(name, ...) call(#name, find("FMOD_" #name)(__VA_ARGS__))

static int clock_of(void *studio)
{
	void *core, *master;
	unsigned long long clock;
	FMOD(Studio_System_GetCoreSystem, studio, &core);
	FMOD(System_GetMasterChannelGroup, core, &master);
	FMOD(ChannelGroup_GetDSPClock, master, &clock, NULL);
	return (int)clock;
}

static void *open_studio(int output, const char *file, int count, char **banks, void **loaded)
{
	void *studio, *core;
	FMOD(Studio_System_Create, &studio, 0x00020230);
	FMOD(Studio_System_GetCoreSystem, studio, &core);
	FMOD(System_SetOutput, core, output);
	FMOD(System_SetSoftwareFormat, core, RATE, 3, 0);
	FMOD(Studio_System_Initialize, studio, 64, 4, 3, (void *)file);
	for (int i = 0; i < count; i++) FMOD(Studio_System_LoadBankFile, studio, banks[i], 0, &loaded[i]);
	return studio;
}

static void print_bus(void *studio, void *instance, void *bank)
{
	void *buses[32], *group, *own;
	char path[256];
	int found, size;
	FMOD(Studio_Bank_GetBusList, bank, buses, 32, &found);
	for (int i = 0; i < found; i++) FMOD(Studio_Bus_LockChannelGroup, buses[i]);
	FMOD(Studio_System_FlushCommands, studio);
	for (FMOD(Studio_EventInstance_GetChannelGroup, instance, &group); group; FMOD(ChannelGroup_GetParentGroup, group, &group))
	{
		for (int i = 0; i < found; i++)
		{
			FMOD(Studio_Bus_GetChannelGroup, buses[i], &own);
			if (own != group) continue;
			FMOD(Studio_Bus_GetPath, buses[i], path, 256, &size);
			printf("\t%s", path);
			return;
		}
	}
	printf("\tbus:/");
}

static void render(Event *e, const char *file, float value, int count, char **banks)
{
	void *loaded[16], *studio = open_studio(5, file, count, banks, loaded), *event, *instance;
	Attributes listener = {{0, 0, 0}, {0, 0, 0}, {0, 0, 1}, {0, 1, 0}}, source = listener;
	int started, state;
	FMOD(Studio_System_SetListenerAttributes, studio, 0, &listener, NULL);
	FMOD(Studio_System_GetEvent, studio, e->path, &event);
	FMOD(Studio_EventDescription_LoadSampleData, event);
	FMOD(Studio_System_FlushSampleLoading, studio);
	for (int take = 0; take < e->takes; take++)
	{
		FMOD(Studio_EventDescription_CreateInstance, event, &instance);
		FMOD(Studio_EventInstance_Set3DAttributes, instance, &source);
		if (e->parameter[0]) call(e->parameter, ((SetParameter)find("FMOD_Studio_EventInstance_SetParameterByName"))(instance, e->parameter, value, 1));
		FMOD(Studio_EventInstance_Start, instance);
		for (int i = 0; i < 2000; i++)
		{
			started = clock_of(studio);
			FMOD(Studio_System_Update, studio);
			FMOD(Studio_EventInstance_GetPlaybackState, instance, &state);
			if (state != 3) break;
			Sleep(1);
		}
		if (!take) print_bus(studio, instance, loaded[0]);
		printf("\t%d", started);
		for (int i = 1; i < e->blocks; i++)
		{
			FMOD(Studio_System_Update, studio);
			if (e->streamed) Sleep(e->blocks < 300 ? 20 : 1);
		}
		FMOD(Studio_EventInstance_Stop, instance, 1);
		FMOD(Studio_EventInstance_Release, instance);
	}
	FMOD(Studio_System_Release, studio);
}

int main(int count, char **args)
{
	void *loaded[16], *events[MAX_EVENTS];
	char file[64];
	int total = 0, used = 0, part = atoi(args[1]), parts = atoi(args[2]);
	FILE *list = fopen("used.txt", "r");
	while (fscanf(list, "%d %d %d %d", &wanted[used].parts[0], &wanted[used].parts[1], &wanted[used].parts[2], &wanted[used].parts[3]) == 4) used++;
	fclose(list);
	library = LoadLibraryA("fmodstudio.dll");
	if (!library) { fprintf(stderr, "could not load fmodstudio.dll\n"); return 1; }
	void *studio = open_studio(4, NULL, count - 3, args + 3, loaded);
	for (int i = 0; i < count - 3; i++)
	{
		int found = 0, size;
		FMOD(Studio_Bank_GetEventList, loaded[i], events, MAX_EVENTS, &found);
		for (int k = 0; k < found; k++)
		{
			Event *e = &all[total];
			int oneshot, parameters, known = 0;
			FMOD(Studio_EventDescription_GetID, events[k], &e->id);
			for (int n = 0; n < used; n++) known |= !memcmp(&wanted[n], &e->id, sizeof(Id));
			for (int n = 0; n < total; n++) if (!memcmp(&all[n].id, &e->id, sizeof(Id))) known = 0;
			if (!known) continue;
			FMOD(Studio_EventDescription_GetPath, events[k], e->path, 256, &size);
			FMOD(Studio_EventDescription_GetLength, events[k], &e->length);
			FMOD(Studio_EventDescription_IsOneshot, events[k], &oneshot);
			FMOD(Studio_EventDescription_IsStream, events[k], &e->streamed);
			FMOD(Studio_EventDescription_GetParameterDescriptionCount, events[k], &parameters);
			for (int n = 0; n < parameters; n++)
			{
				Parameter parameter;
				FMOD(Studio_EventDescription_GetParameterDescriptionByIndex, events[k], n, &parameter);
				if (!(parameter.flags & 4)) strncpy(e->parameter, parameter.name, 127);
			}
			e->looped = !oneshot;
			e->takes = e->looped || e->length > 20000 ? 1 : e->streamed ? 4 : 8;
			e->blocks = (int)((oneshot ? e->length + 3000.0 : e->length * 2.0 + SPARE) / 1000 * RATE / BLOCK) + 1;
			total++;
		}
	}
	FMOD(Studio_System_Release, studio);
	for (int i = part; i < total; i += parts)
	{
		Event *e = &all[i];
		for (int variant = 0; variant < (e->parameter[0] ? 2 : 1); variant++)
		{
			snprintf(file, sizeof file, "%d-%d.wav", i, variant);
			printf("%s\t%d %d %d %d\t%s\t%d\t%d\t%d", e->path, e->id.parts[0], e->id.parts[1], e->id.parts[2], e->id.parts[3], file, e->length, e->blocks * BLOCK, e->looped);
			render(e, file, variant, count - 3, args + 3);
			printf("\n");
		}
	}
	fflush(stdout);
	TerminateProcess(GetCurrentProcess(), 0);
}
