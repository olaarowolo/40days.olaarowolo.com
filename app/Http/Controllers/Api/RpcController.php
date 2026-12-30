<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Rpc\AuthRpc;
use App\Services\Rpc\MenteeRpc;
use App\Services\Rpc\MentorRpc;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * JSON-RPC style endpoint matching the front-end's google.script.run call
 * names. Each call is POST /api/server/{function} with a JSON array of
 * positional arguments; every response is {ok: true, ...} or {ok: false,
 * error} so the client needs no error handling changes.
 */
class RpcController extends Controller
{
    private const HANDLERS = [
        'auth' => AuthRpc::class,
        'mentee' => MenteeRpc::class,
        'mentor' => MentorRpc::class,
    ];

    private const FUNCTIONS = [
        'createMentee' => ['auth', 'createMentee'],
        'loginWithPin' => ['auth', 'loginWithPin'],
        'verifyPin' => ['auth', 'verifyPin'],
        'changePin' => ['auth', 'changePin'],
        'requestLogin' => ['auth', 'requestLogin'],
        'claimLogin' => ['auth', 'claimLogin'],
        'requestPinReset' => ['auth', 'requestPinReset'],
        'signOut' => ['auth', 'signOut'],

        'getMenteeProgress' => ['mentee', 'getMenteeProgress'],
        'getMenteeDay' => ['mentee', 'getMenteeDay'],
        'addMenteeComment' => ['mentee', 'addMenteeComment'],
        'saveMenteeDay' => ['mentee', 'saveMenteeDay'],
        'shareMenteeBlackPage' => ['mentee', 'shareMenteeBlackPage'],
        'getBlackPage' => ['mentee', 'getBlackPage'],
        'restartJourney' => ['mentee', 'restartJourney'],
        'listMentors' => ['mentee', 'listMentors'],
        'buildInfo' => ['mentee', 'buildInfo'],
        'getMessages' => ['mentee', 'getMessages'],
        'sendMessageToMentor' => ['mentee', 'sendMessageToMentor'],
        'exportMyRecordCsv' => ['mentee', 'exportMyRecordCsv'],
        'enrollBeyondSuccess' => ['mentee', 'enrollBeyondSuccess'],

        'createInvite' => ['mentor', 'createInvite'],
        'claimInvite' => ['mentor', 'claimInvite'],
        'listMentees' => ['mentor', 'listMentees'],
        'exportMenteesCsv' => ['mentor', 'exportMenteesCsv'],
        'exportMenteeRecordCsv' => ['mentor', 'exportMenteeRecordCsv'],
        'exportMenteeArchiveCsv' => ['mentor', 'exportMenteeArchiveCsv'],
        'resendCompletionEmails' => ['mentor', 'resendCompletionEmails'],
        'updateMentorName' => ['mentor', 'updateMentorName'],
        'getMenteeRecord' => ['mentor', 'getMenteeRecord'],
        'addComment' => ['mentor', 'addComment'],
        'saveMentorRemark' => ['mentor', 'saveMentorRemark'],
        'reassignMentee' => ['mentor', 'reassignMentee'],
        'approveBackdate' => ['mentor', 'approveBackdate'],
        'approveSubmission' => ['mentor', 'approveSubmission'],
        'setStartDate' => ['mentor', 'setStartDate'],
        'getMentorActivity' => ['mentor', 'getMentorActivity'],
        'sendManualReminder' => ['mentor', 'sendManualReminder'],
        'delistMentee' => ['mentor', 'delistMentee'],
    ];

    public function __invoke(Request $request, string $function): JsonResponse
    {
        $map = self::FUNCTIONS[$function] ?? null;
        if (! $map) {
            return response()->json(['ok' => false, 'error' => 'Unknown function.'], 404);
        }
        $args = $request->json()->all();
        if (! is_array($args)) {
            $args = [];
        }
        try {
            $service = app(self::HANDLERS[$map[0]]);

            return response()->json($service->{$map[1]}(array_values($args)));
        } catch (\InvalidArgumentException|\RuntimeException $e) {
            return response()->json(['ok' => false, 'error' => $e->getMessage()]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['ok' => false, 'error' => 'Something went wrong. Please try again.']);
        }
    }
}
