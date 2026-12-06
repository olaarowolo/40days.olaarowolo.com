<?php

namespace App\Console\Commands;

use App\Support\Streaks;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * Cutover import: reads the per-tab CSV exports of the tracking spreadsheet
 * (File -> Download -> CSV, one file per tab) and upserts every row into the
 * matching MySQL table, preserving IDs, PIN hashes and salts so existing
 * users keep their PINs.
 */
#[Signature('app:import-sheets-csv {path : Directory containing Mentees.csv, Mentors.csv, Responses.csv, ...}')]
#[Description('Import Google Sheets CSV exports into the database.')]
class ImportSheetsCsv extends Command
{
    /** sheet file => [target table => [Sheet header => db column]] */
    private const MAP = [
        'Mentees' => [
            'table' => 'mentees',
            'key' => 'mentee_id',
            'columns' => ['MenteeId' => 'mentee_id', 'Name' => 'name', 'Email' => 'email', 'PinHash' => 'pin_hash', 'Salt' => 'salt', 'MentorEmail' => 'mentor_email', 'StartDate' => 'start_date', 'CreatedAt' => 'created_at', 'LastAccessAt' => 'last_access_at'],
            'lowercase' => ['email'],
        ],
        'Mentors' => [
            'table' => 'mentors',
            'key' => 'mentor_id',
            'columns' => ['MentorId' => 'mentor_id', 'Name' => 'name', 'Email' => 'email', 'PinHash' => 'pin_hash', 'Salt' => 'salt', 'CreatedAt' => 'created_at'],
            'lowercase' => ['email'],
        ],
        'Responses' => [
            'table' => 'responses',
            'key' => 'response_id',
            'columns' => ['ResponseId' => 'response_id', 'MenteeId' => 'mentee_id', 'Day' => 'day', 'Q1' => 'q1', 'Q2' => 'q2', 'Q3' => 'q3', 'OtherReflections' => 'other_reflections', 'Remarks' => 'remarks', 'SubmittedAt' => 'submitted_at', 'UpdatedAt' => 'updated_at'],
        ],
        'ResponsesArchive' => [
            'table' => 'responses_archive',
            'key' => 'archive_id',
            'columns' => ['ArchiveId' => 'archive_id', 'MenteeId' => 'mentee_id', 'Day' => 'day', 'Q1' => 'q1', 'Q2' => 'q2', 'Q3' => 'q3', 'OtherReflections' => 'other_reflections', 'Remarks' => 'remarks', 'SubmittedAt' => 'submitted_at', 'AttemptNo' => 'attempt_no', 'ArchivedAt' => 'archived_at'],
        ],
        'BlackPage' => [
            'table' => 'black_page',
            'key' => 'post_id',
            'columns' => ['PostId' => 'post_id', 'MenteeId' => 'mentee_id', 'AuthorName' => 'author_name', 'Day' => 'day', 'Text' => 'third_question', 'CreatedAt' => 'created_at'],
        ],
        'MentorComments' => [
            'table' => 'mentor_comments',
            'key' => 'comment_id',
            'columns' => ['CommentId' => 'comment_id', 'MenteeId' => 'mentee_id', 'MentorEmail' => 'mentor_email', 'Day' => 'day', 'Text' => 'text', 'CreatedAt' => 'created_at'],
        ],
        'Invites' => [
            'table' => 'invites',
            'key' => 'invite_id',
            'columns' => ['InviteId' => 'invite_id', 'Token' => 'token', 'Name' => 'name', 'Email' => 'email', 'MentorEmail' => 'mentor_email', 'Type' => 'type', 'StartDate' => 'start_date', 'CreatedAt' => 'created_at', 'ExpiresAt' => 'expires_at', 'Used' => 'used'],
        ],
        'BackdateApprovals' => [
            'table' => 'backdate_approvals',
            'key' => 'approval_id',
            'columns' => ['ApprovalId' => 'approval_id', 'MenteeId' => 'mentee_id', 'MentorEmail' => 'mentor_email', 'Day' => 'day', 'CreatedAt' => 'created_at', 'Used' => 'used'],
        ],
        'SubmissionApprovals' => [
            'table' => 'submission_approvals',
            'key' => 'approval_id',
            'columns' => ['ApprovalId' => 'approval_id', 'MenteeId' => 'mentee_id', 'MentorEmail' => 'mentor_email', 'Day' => 'day', 'CreatedAt' => 'created_at', 'Approved' => 'approved'],
        ],
        'Messages' => [
            'table' => 'messages',
            'key' => 'message_id',
            'columns' => ['MessageId' => 'message_id', 'FromEmail' => 'from_email', 'ToEmail' => 'to_email', 'MenteeId' => 'mentee_id', 'Body' => 'body', 'CreatedAt' => 'created_at', 'Read' => 'read_flag'],
        ],
    ];

    public function handle(): int
    {
        $dir = rtrim($this->argument('path'), '/');
        if (! is_dir($dir)) {
            $this->error('Not a directory: '.$dir);

            return self::FAILURE;
        }
        foreach (self::MAP as $file => $spec) {
            $csv = $dir.'/'.$file.'.csv';
            if (! is_file($csv)) {
                $this->line('Skipping '.$file.'.csv (not present).');

                continue;
            }
            $count = $this->importFile($csv, $spec);
            $this->info($file.': imported '.$count.' row(s) into '.$spec['table'].'.');
        }

        return self::SUCCESS;
    }

    private function importFile(string $csv, array $spec): int
    {
        $fh = fopen($csv, 'r');
        if ($fh === false) {
            return 0;
        }
        $header = array_map(fn ($h) => trim((string) $h), (array) fgetcsv($fh));
        $count = 0;
        try {
            while (($row = fgetcsv($fh)) !== false) {
                if ($row === [null] || $row === false) {
                    continue;
                }
                $data = [];
                foreach ($spec['columns'] as $sheetHeader => $column) {
                    $idx = array_search($sheetHeader, $header, true);
                    if ($idx === false) {
                        continue;
                    }
                    $value = $row[$idx] ?? '';
                    if (in_array($column, $spec['lowercase'] ?? [], true)) {
                        $value = strtolower(trim((string) $value));
                    }
                    if (in_array($column, ['start_date'], true) && $value !== '') {
                        $parsed = Streaks::parseStartDate($value);
                        $value = $parsed ? $parsed->toDateString() : null;
                    }
                    if ($value === '' && in_array($column, ['day', 'attempt_no'], true)) {
                        $value = 0;
                    }
                    $data[$column] = $value === '' ? null : $value;
                }
                $key = $data[$spec['key']] ?? null;
                if (! $key) {
                    continue;
                }
                \DB::table($spec['table'])->updateOrInsert([$spec['key'] => $key], $data);
                $count++;
            }
        } finally {
            fclose($fh);
        }

        return $count;
    }
}
